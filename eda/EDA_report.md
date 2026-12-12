
# Exploratory Data Analysis (EDA)
## KPMG AI Research Intelligence Agent

### 1. Objective

The purpose of this analysis was to understand the research dataset, identify common research areas, and validate the data before using it in our RAG pipeline.

### 2. Dataset Overview

Our dataset contains 25 recent AI research papers collected from arXiv.

- Total papers: 25
- Extracted pages: 663
- Unique authors: 249
- Average paper length: 26.52 pages
- Paper length range: 5–60 pages
- Average authors per paper: 10.28
- Average abstract length: approximately 1,499 characters

### 3. Research Categories

All 25 papers are tagged under Artificial Intelligence (cs.AI).

Additional overlapping categories include:

- Machine Learning (cs.LG): 12 papers
- Computational Linguistics (cs.CL): 11 papers
- Computer Vision (cs.CV): 6 papers
- Robotics (cs.RO): 4 papers
- Other categories: q-fin.CP, cs.SE, cs.GR, and q-bio.QM

Papers can belong to multiple categories, so category counts overlap.

### 4. Data Quality

We examined the paper metadata and extracted page records.

- All 25 papers contained the required metadata.
- No empty extracted page-text entries were found.
- No duplicate paper and page combinations were identified.
- Page-level records preserved paper IDs and page numbers.

### 5. Research Themes

We explored the titles and abstracts to identify recurring research topics, including:

- Artificial intelligence agents
- Large language models
- Machine learning
- Retrieval and search
- Robotics
- Computer vision

These themes provide an initial overview of the research areas represented in the dataset. Keyword-based theme identification is exploratory and does not represent a formal topic-modeling evaluation.

### 6. Key Findings

The dataset provides a focused collection of recent AI research, with coverage across machine learning, computational linguistics, and related areas.

Paper lengths vary considerably, making page-level extraction and chunking useful for retrieving specific research passages.

The dataset also passed the main structural quality checks, providing a useful starting point for the downstream RAG pipeline.

### 7. Limitations and Future Improvements

The dataset is relatively small, so expanding research coverage could improve the system's ability to answer a wider range of business questions.

Future improvements could include:

- Incorporating additional academic and industry sources.
- Exploring more advanced research topic classification.
- Comparing embedding models and retrieval strategies.
- Evaluating retrieval relevance and citation accuracy using benchmark questions.

### 8. Conclusion

This EDA helped us better understand the research dataset, identify its main themes, and validate its structure. These findings support the next stages of document preprocessing, embedding generation, and semantic retrieval.
