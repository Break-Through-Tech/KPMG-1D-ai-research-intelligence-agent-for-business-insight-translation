"""Two-stage search over the selected, validated research passage generation."""

import json
import time
from collections.abc import Iterable, Iterator
from typing import Any, Callable

import chromadb
from chromadb.utils.embedding_functions import (
    OpenAIEmbeddingFunction,
    SentenceTransformerEmbeddingFunction,
)

from indexing_pipeline.config import IndexingConfig
from research_pipeline.chunking import canonical_hash, sha256_bytes
from research_pipeline.datasets import load_active_dataset
from research_pipeline.models import PaperMetadata


class E5EmbeddingFunction(SentenceTransformerEmbeddingFunction):
    """Apply E5's passage/query prefixes without changing stored documents."""

    def __call__(self, input: Any):
        texts = [
            text if text.startswith(("query: ", "passage: ")) else f"passage: {text}"
            for text in input
        ]
        return super().__call__(texts)


def query_embedding_text(text: str, provider: str) -> str:
    """Format query text for embedding providers that require query prefixes."""

    return f"query: {text}" if provider == "sentence-transformers-e5" else text


def embedding_device() -> str:
    """Use the GPU when PyTorch can see one (CUDA build on the host), else the CPU (Docker image)."""

    import torch

    return "cuda" if torch.cuda.is_available() else "cpu"


def build_embedding_function(config: IndexingConfig):
    """Create the embedding function selected by the indexing configuration."""

    if config.embedding_provider == "openai":
        return OpenAIEmbeddingFunction(
            model_name=config.embedding_model,
            api_key_env_var="OPENAI_API_KEY",
        )
    if config.embedding_provider == "sentence-transformers":
        # return SentenceTransformerEmbeddingFunction(model_name=config.embedding_model)
        return SentenceTransformerEmbeddingFunction(model_name=config.embedding_model, device=embedding_device())
    if config.embedding_provider == "sentence-transformers-e5":
        # return E5EmbeddingFunction(model_name=config.embedding_model)
        return E5EmbeddingFunction(model_name=config.embedding_model, device=embedding_device())
    raise ValueError(f"Unsupported embedding provider: {config.embedding_provider}")


class PaperIndexer:
    """Keep paper and passage vectors aligned with one published generation."""

    def __init__(self, config=IndexingConfig(), embedding_function=None):
        self.config = config
        self.manifest_path = config.resolve(config.manifest_path)
        self.run_root = config.resolve(config.run_root)
        self.active_pointer = config.resolve(config.active_pointer)
        self.chroma_dir = config.resolve(config.chroma_directory)
        self._source()
        if embedding_function is not None:
            self.embed_fn = embedding_function
        else:
            self.embed_fn = build_embedding_function(config)
        probe = self.embed_fn(input=["validated-passage-index-embedding-probe-v1"])[0]
        self.embedding_dimensions = len(probe)
        self.embedding_fingerprint = canonical_hash({
            "model": config.embedding_model,
            "function": type(self.embed_fn).__module__ + "." + type(self.embed_fn).__qualname__,
            "probe": [float(value) for value in probe],
        })
        self.db = chromadb.PersistentClient(path=str(self.chroma_dir))
        self.papers = self.db.get_or_create_collection(
            config.papers_collection, embedding_function=self.embed_fn, configuration={"hnsw": {"space": "cosine"}}
        )
        self.chunks = self.db.get_or_create_collection(
            config.chunks_collection, embedding_function=self.embed_fn, configuration={"hnsw": {"space": "cosine"}}
        )

    def _source(self):
        """Validate the active data and its search metadata before any index mutation."""
        dataset = load_active_dataset(self.run_root, self.active_pointer)
        manifest_bytes = self.manifest_path.read_bytes()
        if sha256_bytes(manifest_bytes) != dataset.manifest["provenance"]["source_hashes"]["manifest"]:
            raise ValueError("paper manifest differs from active passage generation")
        rows = json.loads(manifest_bytes)
        if not isinstance(rows, list):
            raise ValueError("paper manifest must be a list")
        by_id = {row["paper_id"]: row for row in rows}
        if len(by_id) != len(rows) or sorted((PaperMetadata.from_dict(row) for row in rows),
                                              key=lambda record: record.paper_id) != sorted(
                dataset.papers, key=lambda record: record.paper_id):
            raise ValueError("paper manifest metadata differs from active passage generation")
        included = set(dataset.manifest["included_paper_ids"])
        for paper_id in included:
            row = by_id[paper_id]
            if not isinstance(row.get("abstract"), str) or not row["abstract"].strip():
                raise ValueError(f"missing abstract for indexed paper: {paper_id}")
            if not isinstance(row.get("url"), str) or not row["url"].strip():
                raise ValueError(f"missing URL for indexed paper: {paper_id}")
        return dataset, by_id

    def _ensure_dimensions(self, collection):
        """Recreate a collection when the current embedder changes vector size."""
        stored = collection.get(limit=1, include=["embeddings"])["embeddings"]
        if stored is not None and len(stored) and len(stored[0]) != self.embedding_dimensions:
            name = collection.name
            self.db.delete_collection(name)
            return self.db.get_or_create_collection(
                name, embedding_function=self.embed_fn, configuration={"hnsw": {"space": "cosine"}}
            )
        return collection

    @staticmethod
    def _reconcile(collection, desired, batch_size=1000, progress_callback=None):
        """Upsert changed records and delete vectors absent from the selected corpus."""
        if batch_size < 1:
            raise ValueError("batch_size must be greater than zero")
        stored = collection.get(include=["documents", "metadatas"])
        existing = {identifier: (document, metadata) for identifier, document, metadata in zip(
            stored["ids"], stored["documents"], stored["metadatas"])}
        changed = [(identifier, document, metadata) for identifier, (document, metadata) in desired.items()
                   if existing.get(identifier) != (document, metadata)]
        for start in range(0, len(changed), batch_size):
            batch = changed[start:start + batch_size]
            collection.upsert(ids=[row[0] for row in batch], documents=[row[1] for row in batch],
                              metadatas=[row[2] for row in batch])
            if progress_callback is not None:
                progress_callback(min(start + len(batch), len(changed)), len(changed))
        stale = sorted(set(existing) - set(desired))
        for start in range(0, len(stale), 1000):
            collection.delete(ids=stale[start:start + 1000])
        return len(changed)

    def index_papers(self):
        """Synchronize abstract vectors for the active corpus; return changed count."""
        dataset, by_id = self._source()
        generation = dataset.directory.name
        desired = {}
        for paper_id in dataset.manifest["included_paper_ids"]:
            row = by_id[paper_id]
            desired[paper_id] = (f"{row['title']}. {row['abstract']}",
                                 {"paper_id": paper_id, "title": row["title"], "url": row["url"],
                                  "published": row["published"], "generation": generation,
                                  "embedding_model": self.config.embedding_model,
                                  "embedding_fingerprint": self.embedding_fingerprint})
        self.papers = self._ensure_dimensions(self.papers)
        return self._reconcile(self.papers, desired)

    def index_chunks(
        self, batch_size=1000, progress_callback: Callable[[int, int], None] | None = None
    ):
        """Synchronize exact published passages and source offsets; return changed count."""
        dataset, _ = self._source()
        generation = dataset.directory.name
        desired = {chunk.chunk_id: (chunk.text, {
            "paper_id": chunk.paper_id, "page_number": chunk.page_number,
            "start_character": chunk.start_character, "end_character": chunk.end_character,
            "page_text_sha256": chunk.page_text_sha256,
            "chunking_profile_sha256": chunk.chunking_profile_sha256,
            "title": chunk.title, "pdf_url": chunk.pdf_url, "generation": generation,
            "embedding_model": self.config.embedding_model,
            "embedding_fingerprint": self.embedding_fingerprint,
        }) for chunk in dataset.chunks}
        self.chunks = self._ensure_dimensions(self.chunks)
        return self._reconcile(
            self.chunks, desired, batch_size=batch_size, progress_callback=progress_callback
        )

    def _require_ids(self, collection, expected, generation, name):
        stored = collection.get(where={"generation": generation}, include=["metadatas"])
        actual = set(stored["ids"])
        if actual != set(expected) or any(metadata.get("embedding_fingerprint") !=
                                          self.embedding_fingerprint for metadata in stored["metadatas"]):
            raise RuntimeError(f"{name} index is not synchronized with the active generation")

    def _search_papers(self, question, k, dataset, validate_index=True):
        generation = dataset.directory.name
        if validate_index:
            self._require_ids(self.papers, dataset.manifest["included_paper_ids"], generation, "paper")
        count = len(dataset.manifest["included_paper_ids"])
        if not count:
            return []
        query = query_embedding_text(question, self.config.embedding_provider)
        result = self.papers.query(query_texts=[query], n_results=min(k, count),
                                   where={"generation": generation}, include=["metadatas", "distances"])
        return [{"id": identifier, "title": metadata["title"], "url": metadata["url"],
                 "score": round(1 - distance, 3)} for identifier, metadata, distance in zip(
                     result["ids"][0], result["metadatas"][0], result["distances"][0])]

    def search(self, question, k=5):
        """Return matching papers from the active generation only."""
        dataset, _ = self._source()
        return self._search_papers(question, k, dataset)

    def _search_chunks(self, question, paper_ids, k, dataset, validate_index=True):
        generation = dataset.directory.name
        if validate_index:
            self._require_ids(self.chunks, [chunk.chunk_id for chunk in dataset.chunks], generation, "passage")
        allowed = set(dataset.manifest["included_paper_ids"])
        paper_ids = sorted(set(paper_ids) & allowed)
        if not paper_ids or not dataset.chunks:
            return []
        query = query_embedding_text(question, self.config.embedding_provider)
        result = self.chunks.query(query_texts=[query], n_results=min(k, len(dataset.chunks)),
                                   where={"$and": [{"generation": generation},
                                                   {"paper_id": {"$in": paper_ids}}]},
                                   include=["documents", "metadatas", "distances"])
        return [{"chunk_id": identifier, "paper_id": metadata["paper_id"],
                 "page_number": metadata["page_number"],
                 "start_character": metadata["start_character"],
                 "end_character": metadata["end_character"],
                 "pdf_url": metadata["pdf_url"],
                 "page_text_sha256": metadata["page_text_sha256"], "text": document,
                 "score": round(1 - distance, 3)} for identifier, metadata, document, distance in zip(
                     result["ids"][0], result["metadatas"][0], result["documents"][0],
                     result["distances"][0])]

    def search_chunks(self, question, paper_ids, k=5):
        """Return only active passages from the candidate papers."""
        dataset, _ = self._source()
        return self._search_chunks(question, paper_ids, k, dataset)

    def search_two_stage(self, question, n_papers=10, k=5):
        """Select papers then retrieve their active, citation-bearing passages."""
        dataset, _ = self._source()
        candidates = self._search_papers(question, n_papers, dataset)
        return self._search_chunks(question, [paper["id"] for paper in candidates], k, dataset)

    def iter_search_two_stage(
        self, questions: Iterable[str], n_papers=10, k=5
    ) -> Iterator[tuple[list[dict], float]]:
        """Search multiple questions after validating the active indexes once."""
        dataset, _ = self._source()
        generation = dataset.directory.name
        self._require_ids(self.papers, dataset.manifest["included_paper_ids"], generation, "paper")
        self._require_ids(
            self.chunks, [chunk.chunk_id for chunk in dataset.chunks], generation, "passage"
        )
        for question in questions:
            started = time.perf_counter()
            candidates = self._search_papers(question, n_papers, dataset, validate_index=False)
            results = self._search_chunks(
                question, [paper["id"] for paper in candidates], k, dataset, validate_index=False
            )
            yield results, (time.perf_counter() - started) * 1000


if __name__ == "__main__":
    indexer = PaperIndexer()
    print(indexer.index_papers(), "paper vector(s) updated")
    print(indexer.index_chunks(), "passage vector(s) updated")
    for passage in indexer.search_two_stage("How can we reduce the cost of running LLM agents?"):
        print(passage["score"], passage["paper_id"], "page", passage["page_number"],
              "|", " ".join(passage["text"].split())[:150])
