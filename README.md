# AI Research Intelligence Agent for Business Insight Translation

KAI is a research assistant prototype built for KPMG through Break Through Tech’s Fall 2026 AI Studio. It helps business professionals find relevant public AI research, understand what the papers found, and turn those findings into practical implications and questions to investigate. The goal is to make research easier to use for internal briefings and client conversation preparation. [Challenge project overview](Challenge-Project-Overview.md)

## Project Highlights

- **Research Q&A for business readers.** Ask a question in plain language and follow up in the same conversation. Claude can search the indexed papers and is prompted to summarize findings, explain implications and risks, cite claims by paper title and page, and flag gaps in the available evidence.
- **Evidence you can inspect.** Open **Embeddings used** beneath a response that searched the corpus to see the search queries, ranked passages, source pages, similarity scores, and embeddings. The Database Monitor shows indexed papers, abstracts, arXiv links, and paper and passage embeddings.
- **Refreshable public research corpus.** The checkout includes 55 versioned arXiv PDFs and 1,700 extracted page records. Use **Retrieve New Papers** to check the 10 newest papers in arXiv’s `cs.AI` category and refresh the index. [Paper manifest](data/manifest/papers.json)
- **Reproducible preparation and benchmarking.** The preparation pipeline validates paper and page metadata, preserves page numbers and character offsets in passages, and publishes a hash-verified dataset. The embedding benchmark compares eight models on labeled research questions. [Pipeline guide](docs/pipeline.md) · [Benchmark results](data/evaluation/embedding_comparison_labeled.csv)

## Setup and Installation

### Run the web app with Docker Compose

Install Docker with Compose and have an Anthropic API key available. Run these commands from the repository root. After copying the example file, set `ANTHROPIC_API_KEY` in the git-ignored `.env` before starting the app.

```bash
cp .env.example .env
# Set ANTHROPIC_API_KEY in .env before continuing.
docker compose up --build
```

1. Open the [KAI web app](http://localhost:8080). The [FastAPI docs](http://localhost:8000/docs) expose the backend routes.
2. Seed the index from the bundled page snapshot with the command below. Alternatively, click **Retrieve New Papers** to check arXiv before indexing. The first run may take several minutes while the embedding model downloads and the corpus is indexed.

   ```bash
   curl --fail-with-body -X POST http://localhost:8000/papers/store
   ```

3. Open **Database Monitor** to confirm that papers are indexed, then return to chat. For example, ask “What approaches do the indexed papers describe for reducing the cost of running LLM agents? Summarize the evidence, explain the trade-offs for a business team, and cite the relevant pages.”

Compose starts the React UI, FastAPI backend, and Redis. The app’s Chroma and SQLite databases persist under `data/database/`, and the embedding model cache lives in a Docker volume. Use `docker compose down` to stop the app.

### Run the pipeline locally

Use Python 3.11 or newer from the repository root. The following workflow validates and chunks the bundled page snapshot, inspects the active dataset, and builds the local CLI index. The first indexing run may download model weights. These commands require no Anthropic key.

```bash
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt

PYTHONPATH=src python -m research_pipeline.cli chunk --pages data/manifest/pages.jsonl
PYTHONPATH=src python -m research_pipeline.cli inspect
PYTHONPATH=src python -m indexing_pipeline.indexing
PYTHONPATH=src python -m unittest discover -s tests -v
```

Use `PYTHONPATH=src python -m research_pipeline.cli run` to rebuild the passage dataset directly from the PDFs. The [pipeline guide](docs/pipeline.md) covers explicit arXiv collection, chunking profiles, publication behavior, and PDF extraction limitations.

The standalone indexer writes to `data/chroma/`. To initialize the web app’s index under `data/database/chroma/`, use the app’s **Retrieve New Papers** button or `POST /papers/store`. For an interactive terminal demo, set the Anthropic key and run `python src/initializer.py`. It refreshes the arXiv corpus before indexing and opening a question prompt.

## Data and Retrieval

1. **Collect and prepare.** The refresh workflow downloads public arXiv preprints and stores their metadata and page text. The preparation pipeline splits the cleaned text into overlapping, page-local passages with stable IDs and offsets. The bundled snapshot produces 4,529 passages with the default chunking profile. The original PDFs remain the source for verifying extracted text, tables, figures, and equations. Scanned pages require OCR, which the prototype does not include.
2. **Embed and retrieve.** Chroma stores separate embeddings for paper titles and abstracts and for full-text passages. The web agent searches the active corpus directly for the six closest passages by cosine similarity, using `all-MiniLM-L6-v2`. The standalone indexer and embedding benchmark use two-stage search, ranking papers by title and abstract before searching passages within the selected papers.
3. **Generate and review.** The web backend passes retrieved excerpts and conversation context to Claude. The chat presents the generated answer and exposes the retrieval trace so reviewers can compare claims and implications with the cited evidence. Completed conversations are stored locally in SQLite.

The [exploratory analysis script](data/research_data_analysis.py) summarizes PDF page and word counts, extracts abstract previews and keywords, and produces rough topic and word-count charts.

## Evaluation and Scope

The checked-in embedding benchmark reports paper-level Recall@5, mean reciprocal rank (MRR), and retrieval latency for eight models on 24 labeled questions. E5-large had the highest Recall@5 (0.7729) and MRR (0.7931). MiniLM, the app default, had the lowest median retrieval latency (85.15 ms), with Recall@5 of 0.7386 and MRR of 0.6799. These measurements apply to the benchmark’s two-stage search. [Aggregate results](data/evaluation/embedding_comparison_labeled.csv) · [Per-question results](data/evaluation/embedding_results_labeled.csv)

To rerun the benchmark after preparing the passage dataset, run the command below. It saves progress after each question and supports `--resume` and `--models`. The output flags keep the checked-in results available for comparison.

```bash
PYTHONPATH=src python -m indexing_pipeline.embedding_benchmark \
  --output data/processed/embedding_comparison.csv \
  --details-output data/processed/embedding_results.csv
```

The challenge also calls for evaluating citation support, summary accuracy and clarity, and whether the implications are actionable for business readers. The repository includes candidate questions and a chunking evaluation plan. The reported embedding results leave those answer-quality criteria and the web app’s passage-only retrieval to be evaluated. [Candidate questions](evaluation/benchmark_questions.json) · [Evaluation plan](docs/chunking_evaluation_plan.md)

KAI is a local prototype for public research. Use public, non-sensitive questions. KPMG stakeholders should review the retrieved sources, summaries, and business implications before using outputs for decisions, thought leadership, or client-facing discussions. The corpus covers a limited selection of arXiv preprints, whose findings may still be awaiting peer review.

## Repository Guide

| Path | Contents |
| --- | --- |
| [`src/`](src) | arXiv retrieval, PDF preparation, passage validation, indexing, and embedding benchmarks |
| [`backend/`](backend) | FastAPI routes, Claude integration, passage search, and conversation storage |
| [`ui/react/`](ui/react) | React chat, retrieval trace, and Database Monitor |
| [`data/`](data) | Bundled PDFs, manifests, exploratory analysis, and benchmark outputs |
| [`evaluation/`](evaluation) and [`prompts/`](prompts) | Candidate and labeled questions and prompt development materials |
| [`tests/`](tests) and [`docs/`](docs) | Automated checks, pipeline contracts, and validation notes |
| [`notebooks/`](notebooks) | Exploratory arXiv retrieval and indexing workflows |

## Team Members

| Name                   | GitHub Handle | Contribution                                                             |
|------------------------|---------------|--------------------------------------------------------------------------|
| Bhoomi Patni           | @bhoomipatni  | Researched, compared, and evaluated multiple embedding models to identify the most suitable option for our RAG pipeline, providing a data-driven rationale for the final model selection|
| Pratima Nallapareddy   | @PratimaNallapareddy|  Preprocessing and EDA Research                                                                        |
| Brianna Wilkins        | @b1wilks             | Benchmark Questions                                                                          |
| Samita Bomasamudram    | @samita-boma  |                                                                          |
| Matias Freire          | @MatiasPF1       |           Backend/Frontend & Rag  Pipeline                                                             |
| Chaitanya Raj Shah     | @cr-shah      |   data pipeline/indexing                          |
| Madison Lizbinski      | @Madisonlizbinski   |  Prompts                                                                        |
