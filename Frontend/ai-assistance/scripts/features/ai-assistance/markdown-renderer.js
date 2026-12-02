/* ==========================================================
   HARI MAGA AI
   SAFE DOM-BASED MARKDOWN RENDERER (Zero innerHTML)
   ========================================================== */

import { createEl, createIcon } from "../../utils/dom.js";
import { getSafeLink } from "../../utils/validators.js";
import { showToast } from "../../components/toast.js";

function appendTextWithBreaks(container, text) {
    const lines = String(text).split("\n");
    lines.forEach((line, index) => {
        if (line) {
            container.appendChild(document.createTextNode(line));
        }
        if (index < lines.length - 1) {
            container.appendChild(document.createElement("br"));
        }
    });
}

function renderInlineMarkdown(text, container) {
    const source = String(text ?? "");
    const tokenPattern =
        /(`[^`\n]+`|\[[^\]]+\]\([^)]+\)|\*\*[^*]+\*\*|__[^_]+__|~~[^~]+~~|\*[^*\n]+\*|_[^_\n]+_)/g;

    let lastIndex = 0;
    let match;

    while ((match = tokenPattern.exec(source)) !== null) {
        appendTextWithBreaks(container, source.slice(lastIndex, match.index));
        const token = match[0];

        if (token.startsWith("`")) {
            container.appendChild(
                createEl("code", {
                    className: "markdown-inline-code",
                    text: token.slice(1, -1)
                })
            );
        } else if (token.startsWith("[")) {
            const linkMatch = token.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
            if (linkMatch) {
                const url = getSafeLink(linkMatch[2].trim());
                if (url) {
                    container.appendChild(
                        createEl("a", {
                            className: "markdown-link",
                            text: linkMatch[1],
                            attrs: {
                                href: url,
                                target: "_blank",
                                rel: "noopener noreferrer"
                            }
                        })
                    );
                } else {
                    container.appendChild(document.createTextNode(linkMatch[1]));
                }
            }
        } else if (token.startsWith("**") || token.startsWith("__")) {
            const strong = createEl("strong", "markdown-bold");
            renderInlineMarkdown(token.slice(2, -2), strong);
            container.appendChild(strong);
        } else if (token.startsWith("~~")) {
            const del = createEl("del", "markdown-strikethrough");
            renderInlineMarkdown(token.slice(2, -2), del);
            container.appendChild(del);
        } else if (token.startsWith("*") || token.startsWith("_")) {
            const em = createEl("em", "markdown-italic");
            renderInlineMarkdown(token.slice(1, -1), em);
            container.appendChild(em);
        }

        lastIndex = tokenPattern.lastIndex;
    }

    appendTextWithBreaks(container, source.slice(lastIndex));
}

function splitTableRow(row) {
    return row
        .trim()
        .replace(/^\|/, "")
        .replace(/\|$/, "")
        .split("|")
        .map((cell) => cell.trim());
}

function isTableSeparator(line) {
    if (!line || !line.includes("|")) return false;
    const cells = splitTableRow(line);
    return cells.length > 0 && cells.every((cell) => /^:?-{3,}:?$/.test(cell));
}

function isHorizontalRule(line) {
    return /^\s*([-*_]\s*){3,}$/.test(line);
}

function isBlockStart(lines, index) {
    const line = lines[index] || "";
    return (
        /^#{1,6}\s/.test(line) ||
        /^```/.test(line) ||
        /^\s*[-*+]\s+/.test(line) ||
        /^\s*\d+[.)]\s+/.test(line) ||
        /^\s*>\s?/.test(line) ||
        isHorizontalRule(line) ||
        (index + 1 < lines.length && isTableSeparator(lines[index + 1]))
    );
}

function createCodeBlock(codeText, language = "") {
    const copyBtn = createEl(
        "button",
        {
            type: "button",
            className: "markdown-code-copy",
            attrs: { "aria-label": "Copy code block" }
        },
        [createIcon("fa-regular fa-copy"), "Copy"]
    );

    copyBtn.addEventListener("click", async () => {
        try {
            await navigator.clipboard.writeText(codeText);
            showToast("Code copied to clipboard.", "success", 2000);
        } catch {
            showToast("Unable to copy automatically.", "warning");
        }
    });

    return createEl("div", "markdown-code-block", [
        createEl("div", "markdown-code-header", [
            createEl("span", {
                className: "markdown-code-language",
                text: language || "text"
            }),
            copyBtn
        ]),
        createEl(
            "pre",
            "markdown-code-pre",
            createEl("code", {
                className: "markdown-code-content",
                text: codeText
            })
        )
    ]);
}

function renderMarkdownBlocks(source, container) {
    const lines = String(source ?? "").replace(/\r\n/g, "\n").split("\n");
    let index = 0;

    while (index < lines.length) {
        const line = lines[index];

        if (!line.trim()) {
            index += 1;
            continue;
        }

        if (/^```/.test(line.trim())) {
            const language = line.trim().slice(3).trim().split(/\s+/)[0] || "";
            index += 1;
            const codeLines = [];
            while (index < lines.length && !/^```\s*$/.test(lines[index].trim())) {
                codeLines.push(lines[index]);
                index += 1;
            }
            if (index < lines.length) index += 1;
            container.appendChild(createCodeBlock(codeLines.join("\n"), language));
            continue;
        }

        const headingMatch = line.match(/^(#{1,6})\s+(.+)$/);
        if (headingMatch) {
            const level = headingMatch[1].length;
            const heading = createEl(`h${level}`, {
                className: `markdown-heading markdown-heading--${level}`
            });
            renderInlineMarkdown(headingMatch[2], heading);
            container.appendChild(heading);
            index += 1;
            continue;
        }

        if (isHorizontalRule(line)) {
            container.appendChild(createEl("hr", "markdown-horizontal-rule"));
            index += 1;
            continue;
        }

        if (/^\s*>/.test(line)) {
            const quoteLines = [];
            while (index < lines.length && /^\s*>/.test(lines[index])) {
                quoteLines.push(lines[index].replace(/^\s*>\s?/, ""));
                index += 1;
            }
            const quote = createEl("blockquote", "markdown-blockquote");
            renderMarkdownBlocks(quoteLines.join("\n"), quote);
            container.appendChild(quote);
            continue;
        }

        if (
            index + 1 < lines.length &&
            line.includes("|") &&
            isTableSeparator(lines[index + 1])
        ) {
            const headerRow = line;
            index += 2;
            const bodyRows = [];
            while (
                index < lines.length &&
                lines[index].includes("|") &&
                lines[index].trim()
            ) {
                bodyRows.push(lines[index]);
                index += 1;
            }
            const thead = createEl(
                "thead",
                {},
                createEl(
                    "tr",
                    {},
                    splitTableRow(headerRow).map((c) => {
                        const th = document.createElement("th");
                        renderInlineMarkdown(c, th);
                        return th;
                    })
                )
            );
            const tbody = createEl(
                "tbody",
                {},
                bodyRows.map((rowText) =>
                    createEl(
                        "tr",
                        {},
                        splitTableRow(rowText).map((c) => {
                            const td = document.createElement("td");
                            renderInlineMarkdown(c, td);
                            return td;
                        })
                    )
                )
            );
            container.appendChild(
                createEl(
                    "div",
                    "markdown-table-wrapper",
                    createEl("table", "markdown-table", [thead, tbody])
                )
            );
            continue;
        }

        if (/^\s*[-*+]\s+/.test(line)) {
            const list = createEl("ul", "markdown-list markdown-list--unordered");
            while (index < lines.length && /^\s*[-*+]\s+/.test(lines[index])) {
                const li = document.createElement("li");
                renderInlineMarkdown(lines[index].replace(/^\s*[-*+]\s+/, ""), li);
                list.appendChild(li);
                index += 1;
            }
            container.appendChild(list);
            continue;
        }

        if (/^\s*\d+[.)]\s+/.test(line)) {
            const list = createEl("ol", "markdown-list markdown-list--ordered");
            while (index < lines.length && /^\s*\d+[.)]\s+/.test(lines[index])) {
                const li = document.createElement("li");
                renderInlineMarkdown(lines[index].replace(/^\s*\d+[.)]\s+/, ""), li);
                list.appendChild(li);
                index += 1;
            }
            container.appendChild(list);
            continue;
        }

        const paragraphLines = [line];
        index += 1;
        while (
            index < lines.length &&
            lines[index].trim() &&
            !isBlockStart(lines, index)
        ) {
            paragraphLines.push(lines[index]);
            index += 1;
        }
        const paragraph = createEl("p", "markdown-paragraph");
        renderInlineMarkdown(paragraphLines.join("\n"), paragraph);
        container.appendChild(paragraph);
    }
}

export function renderMarkdown(text) {
    const container = createEl("div", "markdown-content");
    renderMarkdownBlocks(text || "", container);
    return container;
}
