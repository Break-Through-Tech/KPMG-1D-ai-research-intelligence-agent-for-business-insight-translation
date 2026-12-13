# AI Research Intelligence Agent for Business Insight Translation
---

### 👥 **Team Members**


| Name                   | GitHub Handle | Contribution                                                             |
|------------------------|---------------|--------------------------------------------------------------------------|
| Bhoomi Patni           | @bhoomipatni  | Researched, compared, and evaluated multiple embedding models to identify the most suitable option for our RAG pipeline, providing a data-driven rationale for the final model selection|
| Pratima Nallapareddy   | @PratimaNallapareddy|  Preprocessing, EDA Research, Preservation of chat history, & backend bug fixes                                                                   |
| Brianna Wilkins        | @b1wilks             | Benchmark Questions                                                                          |
| Samita Bomasamudram    | @samita-boma  | EDA reseach, evaluting the model                                                                        |
| Matias Freire          | @MatiasPF1       |           Backend/Frontend & Rag  Pipeline                                                             |
| Chaitanya Raj Shah     | @cr-shah      |   data pipeline/indexing                          |
| Madison Lizbinski      | @Madisonlizbinski   |  Prompts                                                                        |

---

## 🎯 **Project Highlights**

- Versioned manifest for 25 tracked research PDFs and validated citation metadata.
- Reproducible paper ingestion with explicit arXiv collection and offline tests.
- Page-by-page PDF extraction with original page citations and conservative cleanup.
- Three deterministic page-local chunking profiles, exact source offsets, and
  hash-verified datasets selected through an atomic active pointer.
- Two-stage paper and passage indexing over the selected validated dataset.

---

## 👩🏽‍💻 **Setup and Installation**

The current implementation validates a fixed paper manifest, extracts
citation-preserving PDF pages, prepares reconstructable passages, and indexes
the selected passage generation for two-stage search. Use Python 3.11 or newer
and run from the repository root:

```bash
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
PYTHONPATH=src python -m research_pipeline.ingestion_cli ingest
PYTHONPATH=src python -m research_pipeline.extraction_cli
PYTHONPATH=src python -m research_pipeline.cli run
PYTHONPATH=src python -m research_pipeline.cli inspect
PYTHONPATH=src python -m indexing_pipeline.indexing
PYTHONPATH=src python -m unittest discover -s tests -v
```

Ingestion uses the standard library; extraction uses patched `pypdf[fonts]==6.19.0`
and pinned `fonttools==4.66.1` for embedded font decoding.
The preparation commands use the 25 tracked PDFs without network access. Indexing
may download the configured embedding model on its first run.
Ingestion writes `data/processed/papers.jsonl`; extraction writes
`data/processed/pages.jsonl`. Complete runs publish staged output. Partial or
failed extraction preserves previous pages by default; `--allow-partial`
explicitly allows usable incomplete output but still returns exit code 2.
Total failure returns 3 and never publishes.

The original five-paper ingestion/extraction fixture produced 104 pages and
373,976 cleaned characters. The current committed manifest contains 25 papers
and 663 page records; the validated character-profile run produced 1,774
passages, with no excluded papers.
Validation rejects mismatched paper/version URLs and shared PDF locations;
downloads publish atomically and failed temporary writes are cleaned up.

Generated catalogs and newly downloaded PDFs are ignored by Git; the current
25-paper corpus is tracked under `data/Retrieve_Papers/`. Optional collection accepts
explicit versioned arXiv IDs and downloads PDFs only when requested.

See [the pipeline guide](docs/pipeline.md) for commands, data contracts,
validation, PDF limitations, and the original passage handoff.
See [the PR 2 review fixes](docs/pr2_review_fixes.md) for the audit corrections
and the extraction comparison after the dependency upgrade.
The combined `run` command leaves those legacy catalog/page files untouched.
It publishes complete generations under `data/processed/runs/<manifest-hash>/`
and selects one through `data/processed/active_run.json`. Consumers must use the
validating loader, not assume the newest directory is active. Run `chunk` to
consume existing pages without reparsing PDFs. Processing codes remain 0/2/3;
partial publication requires `--allow-partial`.

The default `boundary_characters` profile uses up to 1,800 characters with
200-character overlap; `--profile fixed_characters` is the comparison baseline.
Optional `--profile tokenizer` requires installing `requirements-tokenizers.txt`
and explicitly providing a local tokenizer JSON, model ID and revision. It uses
actual tokenizer counts, not a characters-per-token estimate, and does not
download assets or run an embedding model. See [the guide](docs/pipeline.md).

To index the committed 25-paper page snapshot without reparsing PDFs, first
publish its validated passage generation, then run the indexer:

```bash
PYTHONPATH=src python -m research_pipeline.cli chunk --pages data/manifest/pages.jsonl
PYTHONPATH=src python -m research_pipeline.cli inspect
PYTHONPATH=src python -m indexing_pipeline.indexing
```

`src/initializer.py` refreshes recent arXiv pages, publishes a complete passage
generation, and then indexes it. That interactive path uses the network and
needs a local `ANTHROPIC_API_KEY` for answers. The indexer itself does not call
an answer model. The index records an embedding fingerprint and rebuilds
vectors when the embedding output changes; search rejects an index that has not
been refreshed. Run `PYTHONPATH=src python -m unittest tests.test_indexing_pipeline -v`
for offline indexing checks without embedding model weights.

See [PR3 verification](docs/pr3_validation.md) and
[the evaluation plan](docs/chunking_evaluation_plan.md).
The indexer now consumes the active validated passage generation, including
its stable chunk IDs and source offsets. Retrieval quality has been evaluated across eight embedding models using Recall@5, Mean Reciprocal Rank (MRR), and retrieval latency. 
Candidate questions live in
[`evaluation/benchmark_questions.json`](evaluation/benchmark_questions.json).

The local embedding benchmark compares MiniLM, BGE-small, MPNet, BGE-base,
BGE-large, E5-large, E5-base, and GTE-base. It combines the labeled questions in
`evaluation/benchmark_questions_2.json` and `evaluation/prompts_labeled.json`;
unanswerable questions without relevance labels are excluded from retrieval
scoring. Run `PYTHONPATH=src python -m indexing_pipeline.embedding_benchmark`.
The aggregate comparison is written to
`data/evaluation/embedding_comparison_labeled.csv`; per-question results are
written to `data/evaluation/embedding_results_labeled.csv`. E5 models use the
required `query:` and `passage:` prefixes. All benchmark models run locally and
do not require an API key. The benchmark prints passage-index and per-question
progress, saves both CSVs after each completed question, and can continue from
saved results with `--resume` after an interruption.

---

## 🏗️ **Project Overview**

**Describe:**

**Connection to Break Through Tech AI Program**: This project is part of the Break Through Tech AI Studio, where students work with industry partners to apply AI and machine learning concepts to real-world business challenges. Our team is applying concepts including natural language processing, retrieval-augmented generation (RAG), embeddings, vector search, and large language models to develop a practical AI solution.

**AI Studio host company, project objective, and scope:**: Our AI Studio host company is KPMG, and our project focuses on developing an AI Research Intelligence Agent for Business Insight Translation. The objective is to help users identify relevant AI research, retrieve supporting information from research papers, generate concise summaries with citations, and translate technical findings into actionable business insights. The project scope includes building a research data ingestion pipeline, developing and evaluating a RAG-based retrieval system, implementing LLM-based summarization, and creating a framework for translating technical research into business-relevant recommendations.

**Real World Impact**: AI research is advancing rapidly, making it difficult for businesses to efficiently identify and understand developments that may affect their strategies, products, and operations. Our project aims to reduce the time and effort required to navigate technical research by connecting relevant academic findings with practical business applications. A successful solution could help professionals more efficiently monitor emerging AI developments, evaluate their relevance, and make more informed decisions about potential opportunities and applications.


---

## 📊 **Data Exploration**

**You might consider describing the following (as applicable):**

* The dataset(s) used: origin, format, size, type of data
* Data exploration and preprocessing approaches
* Insights from your Exploratory Data Analysis (EDA)
* Challenges and assumptions when working with the dataset(s)

**Potential visualizations to include:**

* Plots, charts, heatmaps, feature visualizations, sample dataset images

---

## 🧠 **Model Development**

**You might consider describing the following (as applicable):**

* Model(s) used (e.g., CNN with transfer learning, regression models)
* Feature selection and Hyperparameter tuning strategies
* Training setup (e.g., % of data for training/validation, evaluation metric, baseline performance)
Our project implements a Retrieval-Augmented Generation (RAG) pipeline to help KPMG teams efficiently discover, summarize, and verify AI research from arXiv.

Models and Architecture

Embedding Models: Evaluated eight pretrained embedding models to identify the optimal balance between retrieval accuracy and computational efficiency:

all-MiniLM-L6-v2

bge-small-en-v1.5

all-mpnet-base-v2

bge-base-en-v1.5

bge-large-en-v1.5

e5-large-v2

e5-base-v2

gte-base

Model Optimization and Evaluation

Rather than training models from scratch, we focused on evaluating pretrained embedding models and optimizing retrieval strategies. We explored model selection, top-k retrieval, and reranking to improve the relevance of retrieved research passages.

The embedding models were evaluated using three primary metrics:

Recall@5: Measures the proportion of relevant documents retrieved within the top five results.

Mean Reciprocal Rank (MRR): Measures how highly the first relevant document is ranked.

Retrieval Latency: Measures the time required to retrieve relevant documents.

---

## 📈 **Results & Key Findings**

**You might consider describing the following (as applicable):**

* Performance metrics (e.g., Accuracy, F1 score, RMSE)
* How your model performed
* Insights from evaluating model fairness

**Potential visualizations to include:**

* Confusion matrix, precision-recall curve, feature importance plot, prediction distribution, outputs from fairness or explainability tools

Key Findings

Highest retrieval accuracy: E5-large-v2 achieved the highest Recall@5 and MRR, making it the strongest model in terms of retrieval quality.

Fastest retrieval: MiniLM achieved the lowest average latency while maintaining competitive retrieval accuracy.

Balanced performance: MPNet demonstrated a strong balance between retrieval quality and computational efficiency, with average latency below 200 milliseconds.

Model size does not guarantee performance: Larger embedding models did not consistently outperform smaller models across all evaluation metrics.

Research traceability: The prototype enables users to retrieve relevant research, generate summaries with citations, inspect supporting passages, and identify potential citation gaps.

These findings demonstrate that embedding model selection should align with business priorities, including accuracy, responsiveness, scalability, and computational cost.

---

## 🚀 **Next Steps**

**You might consider addressing the following (as applicable):**

* What are some of the limitations of your model?
* What would you do differently with more time/resources?
* What additional datasets or techniques would you explore?

Limitations: The current system is limited to arXiv research papers and faces trade-offs between retrieval accuracy and latency, along with potential citation inaccuracies.
Future Improvements: With additional time and resources, we would improve citation verification, optimize retrieval performance, and conduct more extensive user testing.
Additional Datasets and Techniques: We would explore additional academic databases, hybrid search, advanced reranking techniques, and alternative document chunking strategies.

---

## 📝 **License**

Specify how your project can be used by others. Choose an appropriate license and link it here (e.g., MIT, Apache 2.0). Make sure your Challenge Advisor approves of the selected license type. 

**Example:**
This project is licensed under the MIT License.

---

## 📄 **References** (Optional but encouraged)

Cite relevant papers, articles, or resources that supported your project.

---

## 🙏 **Acknowledgements** (Optional but encouraged)

Thank your Challenge Advisor, host company representatives, TA, and others who supported your project.
