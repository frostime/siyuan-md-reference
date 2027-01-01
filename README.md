# Markdown Reference

[简体中文](./README.zh-CN.md) | **English**

This widget addresses a common need: copying external Markdown into SiYuan (for example, AI output) purely as a read-only reference. Such content is typically bulky, low-value, and not meant to be searched.

Copying it directly into SiYuan content blocks is wasteful. SiYuan converts the pasted Markdown into block structures and indexes it, and enables dynamic loading when the text is large. In practice, the user only needs a copy of low-value AI output for reading. Without a boundary, AI output can quickly flood and pollute the notebook.

A simple approach is to store the AI slop in an asset file and display it in the note — that is exactly what this widget does.

The widget essentially does two things:
- Creates an asset file and inserts it into the note
- Renders the Markdown itself so you can read the content

Features:

1. Matches the rendering style of the current theme
2. Supports LaTeX math rendering
3. Supports multiple tabs
4. Supports a floating outline: collapsible headings (expanded to h3 by default), click to jump, scroll highlighting
5. Supports exporting the data file or Markdown files

![](./assets/example-A.webp)

![](./assets/example-B.webp)
