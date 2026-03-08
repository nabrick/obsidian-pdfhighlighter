// main.js

const { Plugin, Notice, Modal, Setting, ItemView, normalizePath } = require("obsidian");
const VIEW_TYPE_HIGHLIGHT_PANEL = "pdfhighlighter-panel";

module.exports = class PdfHighlighterPlugin extends Plugin {
  async onload() {
    new Notice("Plugin PdfHighlighter activado");
    this.highlightMode = false;

    this.addRibbonIcon("pen", "Modo resaltado", () => {
      this.toggleHighlightMode();
      if (this.highlightMode) this.activateView();
      else this.closeView();
    });

    this.registerView(VIEW_TYPE_HIGHLIGHT_PANEL, (leaf) => new HighlightView(leaf, this));

    this.registerEvent(
      this.app.workspace.on("file-open", (file) => {
        this.loadAndDrawHighlightsWithRetry();
        const panel = this.app.workspace.getLeavesOfType(VIEW_TYPE_HIGHLIGHT_PANEL)[0];
        if (panel?.view?.onOpen) panel.view.onOpen();
      })
    );

    this.registerEvent(
      this.app.vault.on("delete", async (file) => {
        if (file.extension === "pdf") {
          const mdPath = this.getHighlightMdPath(file);
          const exists = await this.app.vault.adapter.exists(mdPath);
          if (exists) {
            await this.app.vault.adapter.remove(mdPath);
            new Notice(`Eliminados los resaltados de ${file.basename}.pdf`);
          }
        }
      })
    );

    await this.cleanupOrphanHighlightFiles();
  }

  onunload() {
    this.app.workspace.getLeavesOfType(VIEW_TYPE_HIGHLIGHT_PANEL).forEach((leaf) => leaf.detach());
    const btn = document.getElementById("pdf-highlight-btn");
    if (btn) btn.remove();
    new Notice("Plugin PdfHighlighter desactivado");
  }

  async cleanupOrphanHighlightFiles() {
    const files = this.app.vault.getFiles();
    const highlightFiles = files.filter(
      (f) => f.extension === "md" && f.basename.endsWith(".highlights")
    );

    for (const mdFile of highlightFiles) {
      const pdfPath = mdFile.path.replace(/\.highlights\.md$/, ".pdf");
      const pdfExists = await this.app.vault.adapter.exists(pdfPath);
      if (!pdfExists) {
        await this.app.vault.delete(mdFile);
        new Notice(`Eliminado: ${mdFile.name} (PDF inexistente)`);
      }
    }
  }

  isPdfActive() {
    const doc = this.getPdfIframeDocument() ?? document;
    const viewer = doc.querySelector(".pdfViewer");
    return viewer && (viewer.offsetParent !== null || viewer.clientHeight > 0);
  }

  getPdfIframeDocument() {
    const iframe = document.querySelector(".pdf-container iframe");
    return iframe?.contentDocument ?? null;
  }

  toggleHighlightMode() {
    this.highlightMode = !this.highlightMode;
    new Notice(`Modo resaltado: ${this.highlightMode ? "Activado" : "Desactivado"}`);

    const btn = document.getElementById("pdf-highlight-btn");

    if (this.highlightMode) {
      if (!btn) this.createHighlightButton();
      else btn.style.display = "block";
      this.loadAndDrawHighlightsWithRetry();
    } else {
      if (btn) btn.style.display = "none";
    }
  }

  generateUUID() {
    if (typeof crypto !== "undefined" && crypto.randomUUID) {
      return crypto.randomUUID();
    }
    return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
      const r = (Math.random() * 16) | 0;
      const v = c === "x" ? r : (r & 0x3) | 0x8;
      return v.toString(16);
    });
  }

  getHighlightMdPath(pdfFile) {
    const parentPath = pdfFile.parent?.path ?? "";
    const base = parentPath && parentPath !== "/" ? `${parentPath}/` : "";
    return normalizePath(`${base}${pdfFile.basename}.highlights.md`);
  }

  async ensureHighlightMdExists(mdPath, pdfFile) {
    const exists = await this.app.vault.adapter.exists(mdPath);
    if (!exists) {
      const title = `# Resaltados de ${pdfFile.basename}.pdf\n\n\`\`\`json\n[]\n\`\`\`\n`;
      await this.app.vault.adapter.write(mdPath, title);
    }
  }

  async readHighlightsFromMd(mdPath) {
    const raw = await this.app.vault.adapter.read(mdPath);
    const match = raw.match(/```json\s*([\s\S]*?)\s*```/);
    if (!match) return { list: [], raw };
    try {
      const list = JSON.parse(match[1]);
      return { list: Array.isArray(list) ? list : [], raw };
    } catch {
      return { list: [], raw };
    }
  }

  async writeHighlightsToMd(mdPath, newList, previousRaw) {
    const jsonBlock = "```json\n" + JSON.stringify(newList, null, 2) + "\n```";
    let next = previousRaw;
    if (/```json[\s\S]*?```/.test(previousRaw)) {
      next = previousRaw.replace(/```json[\s\S]*?```/, jsonBlock);
    } else {
      next = previousRaw + "\n\n" + jsonBlock + "\n";
    }
    await this.app.vault.adapter.write(mdPath, next);
  }

  async saveHighlightRecord(record) {
    const pdfFile = this.app.workspace.getActiveFile();
    if (!pdfFile) return;

    const mdPath = this.getHighlightMdPath(pdfFile);
    await this.ensureHighlightMdExists(mdPath, pdfFile);

    const { list, raw } = await this.readHighlightsFromMd(mdPath);
    const idx = list.findIndex((h) => h.id === record.id);
    if (idx !== -1) list[idx] = record;
    else list.push(record);

    await this.writeHighlightsToMd(mdPath, list, raw);
  }

  async loadDataFile() {
    const pdfFile = this.app.workspace.getActiveFile();
    if (!pdfFile) return [];
    const mdPath = this.getHighlightMdPath(pdfFile);
    const exists = await this.app.vault.adapter.exists(mdPath);
    if (!exists) return [];
    const { list } = await this.readHighlightsFromMd(mdPath);
    return list;
  }

  async removeHighlightById(id) {
    const pdfFile = this.app.workspace.getActiveFile();
    if (!pdfFile) return;
    const mdPath = this.getHighlightMdPath(pdfFile);
    const exists = await this.app.vault.adapter.exists(mdPath);
    if (!exists) return;
    const { list, raw } = await this.readHighlightsFromMd(mdPath);
    const next = list.filter((h) => h.id !== id);
    await this.writeHighlightsToMd(mdPath, next, raw);
  }

  createHighlightButton() {
    const btn = document.createElement("button");
    btn.id = "pdf-highlight-btn";
    btn.textContent = "✍️ Resaltar";
    Object.assign(btn.style, {
      position: "fixed",
      bottom: "80px",
      right: "20px",
      zIndex: "9999",
      padding: "10px 16px",
      fontSize: "16px",
      borderRadius: "8px",
      background: "#c4b625",
      border: "none",
      color: "#000",
      boxShadow: "0 2px 6px rgba(0,0,0,0.3)",
      cursor: "pointer"
    });

    btn.onclick = async () => {
      const doc = this.getPdfIframeDocument() ?? document;
      const sel = doc.defaultView
        ? doc.defaultView.getSelection()
        : window.getSelection();
      const text = sel?.toString().trim();

      if (!text) {
        new Notice("Selecciona texto antes de resaltar");
        return;
      }

      await this.handleSelectionHighlight();
    };

    document.body.appendChild(btn);
  }

  async handleSelectionHighlight() {
    const doc = this.getPdfIframeDocument() ?? document;
    const sel = doc.defaultView
      ? doc.defaultView.getSelection()
      : window.getSelection();
    const text = sel?.toString().trim();
    if (!text) return;

    if (!sel.rangeCount) {
      new Notice("No se encontró el rango de la selección.");
      return;
    }

    const range = sel.getRangeAt(0);
    const startNode = range.startContainer?.parentElement || range.startContainer;
    const pageEl = startNode?.closest ? startNode.closest(".page") : null;
    const textLayer = pageEl?.querySelector?.(".textLayer");

    if (!pageEl || !textLayer) {
      new Notice("No pude ubicar la página o capa de texto del PDF.");
      return;
    }

    const selectionRect = range.getBoundingClientRect();
    const layerRect = textLayer.getBoundingClientRect();

    const coords = {
      x: (selectionRect.left - layerRect.left) / layerRect.width,
      y: (selectionRect.top - layerRect.top) / layerRect.height,
      width: selectionRect.width / layerRect.width,
      height: selectionRect.height / layerRect.height
    };

    new HighlightModal(this, async ({ note, color }) => {
      const record = {
        id: this.generateUUID(),
        page: parseInt(pageEl.getAttribute("data-page-number")),
        text,
        color,
        note,
        coords,
        timestamp: new Date().toISOString()
      };

      await this.saveHighlightRecord(record);
      this.drawHighlight(textLayer, coords, record.color, record.note, record.id);
      new Notice("Texto resaltado.");

      const panel = this.app.workspace.getLeavesOfType(VIEW_TYPE_HIGHLIGHT_PANEL)[0];
      if (panel?.view?.onOpen) await panel.view.onOpen();
    }).open();
  }

  async loadAndDrawHighlightsWithRetry(attempts = 10, intervalMs = 500) {
    const file = this.app.workspace.getActiveFile();
    if (!file || file.extension !== "pdf") return;

    for (let i = 0; i < attempts; i++) {
      if (this.isPdfActive()) {
        await this.loadAndDrawHighlights();
        return;
      }
      await new Promise((res) => setTimeout(res, intervalMs));
    }
    await this.loadAndDrawHighlights();
  }

  async loadAndDrawHighlights() {
    const file = this.app.workspace.getActiveFile();
    if (!file || file.extension !== "pdf") return;

    const highlights = await this.loadDataFile();
    const doc = this.getPdfIframeDocument() ?? document;

    highlights.forEach((h) => {
      const page = doc.querySelector(`.page[data-page-number="${h.page}"]`);
      const textLayer = page?.querySelector(".textLayer");
      if (!textLayer) return;
      this.drawHighlight(textLayer, h.coords, h.color, h.note, h.id);
    });
  }

  drawHighlight(textLayer, coords, color, note, id) {
    const highlight = document.createElement("div");
    highlight.className = "pdf-highlight";
    highlight.dataset.id = id;
    Object.assign(highlight.style, {
      left: `${coords.x * 100}%`,
      top: `${coords.y * 100}%`,
      width: `${coords.width * 100}%`,
      height: `${coords.height * 100}%`,
      background: color,
      position: "absolute",
      opacity: "0.4",
      zIndex: "10",
      borderRadius: "3px",
      pointerEvents: "auto",
      cursor: "pointer"
    });

    highlight.onmouseenter = () => {
      highlight.style.opacity = "0.65";
      highlight.style.outline = "2px solid rgba(255,255,255,0.4)";
      this.showNoteTooltip(note, highlight);
    };
    highlight.onmouseleave = () => {
      highlight.style.opacity = "0.4";
      highlight.style.outline = "none";
      this.hideTooltip();
    };

    highlight.oncontextmenu = async (e) => {
      e.preventDefault();
      highlight.remove();
      await this.removeHighlightById(id);
      const panel = this.app.workspace.getLeavesOfType(VIEW_TYPE_HIGHLIGHT_PANEL)[0];
      if (panel?.view?.onOpen) await panel.view.onOpen();
      new Notice("Resaltado eliminado.");
    };

    textLayer.appendChild(highlight);
  }

  removeHighlightElementById(id) {
    const doc = this.getPdfIframeDocument() ?? document;
    const el = doc.querySelector(`.pdf-highlight[data-id="${id}"]`);
    if (el) el.remove();
  }

  showNoteTooltip(note, el) {
    this.hideTooltip();

    const rect = el.getBoundingClientRect();
    const tooltip = document.createElement("div");
    tooltip.className = "pdf-note-tooltip";
    tooltip.textContent = note || "(sin nota)";

    Object.assign(tooltip.style, {
      position: "fixed",
      top: `${rect.top - 34}px`,
      left: `${rect.left}px`,
      zIndex: "99999"
    });

    document.body.appendChild(tooltip);
    this.currentTooltip = tooltip;
  }

  hideTooltip() {
    if (this.currentTooltip) {
      this.currentTooltip.remove();
      this.currentTooltip = null;
    }
  }

  async activateView() {
    let leaf = this.app.workspace.getLeavesOfType(VIEW_TYPE_HIGHLIGHT_PANEL)[0];
    if (!leaf) {
      leaf = this.app.workspace.getRightLeaf(false);
      await leaf.setViewState({ type: VIEW_TYPE_HIGHLIGHT_PANEL, active: true });
    }
    this.app.workspace.revealLeaf(leaf);
  }

  closeView() {
    const leaves = this.app.workspace.getLeavesOfType(VIEW_TYPE_HIGHLIGHT_PANEL);
    for (const leaf of leaves) leaf.detach();
  }
};

class HighlightModal extends Modal {
  constructor(plugin, onSubmit, initialNote = "", initialColor = "#c4b625") {
    super(plugin.app);
    this.plugin = plugin;
    this.onSubmit = onSubmit;
    this.initialNote = initialNote;
    this.initialColor = initialColor;
  }

  onOpen() {
    const { contentEl } = this;
    contentEl.createEl("h2", { text: "Nuevo resaltado" });

    let note = this.initialNote;
    let color = this.initialColor;

    new Setting(contentEl)
      .setName("Nota")
      .addText((text) =>
        text
          .setPlaceholder("Escribe una nota")
          .setValue(note)
          .onChange((value) => { note = value; })
      );

    new Setting(contentEl)
      .setName("Color")
      .addDropdown((dropdown) =>
        dropdown
          .addOptions({
            "#c4b625": "Amarillo",
            "#00cc00": "Verde",
            "#009acd": "Azul",
            "#cc5891": "Rosa"
          })
          .setValue(color)
          .onChange((v) => { color = v; })
      );

    new Setting(contentEl).addButton((btn) =>
      btn
        .setButtonText("Guardar")
        .setCta()
        .onClick(() => {
          this.close();
          this.onSubmit({ note, color });
        })
    );
  }

  onClose() {
    this.contentEl.empty();
  }
}

class HighlightView extends ItemView {
  constructor(leaf, plugin) {
    super(leaf);
    this.plugin = plugin;
  }

  getViewType() { return VIEW_TYPE_HIGHLIGHT_PANEL; }
  getDisplayText() { return "Resaltados PDF"; }
  getIcon() { return "pen"; }

  async onOpen() {
    const container = this.containerEl.children[1];
    container.empty();
    const content = container.createDiv({ cls: "highlight-list" });

    const file = this.plugin.app.workspace.getActiveFile();
    if (!file || file.extension !== "pdf") {
      content.createDiv({ text: "Abre un PDF para ver sus resaltados.", cls: "highlight-empty" });
      return;
    }

    const highlights = await this.plugin.loadDataFile();

    if (highlights.length === 0) {
      content.createDiv({ text: "Sin resaltados todavía.", cls: "highlight-empty" });
      return;
    }

    highlights.forEach((h) => {
      const item = content.createDiv({ cls: "highlight-item" });

      const meta = item.createDiv({ cls: "highlight-meta" });
      const dot = meta.createDiv({ cls: "highlight-color-dot" });
      dot.style.background = h.color || "#c4b625";
      meta.createDiv({ text: `p. ${h.page}`, cls: "highlight-page-badge" });

      const preview = h.text.length > 100 ? h.text.substring(0, 100) + "…" : h.text;
      const textEl = item.createDiv({ text: preview, cls: "highlight-text" });

      if (h.note) {
        item.createDiv({ text: h.note, cls: "highlight-note-text" });
      }

      textEl.onclick = () => {
        const doc = this.plugin.getPdfIframeDocument() ?? document;
        const page = doc.querySelector(`.page[data-page-number="${h.page}"]`);
        if (page) page.scrollIntoView({ behavior: "smooth" });
      };

      const btnContainer = item.createDiv({ cls: "highlight-actions" });

      const editBtn = btnContainer.createEl("button", { text: "✏️" });
      editBtn.onclick = async () => {
        new HighlightModal(
          this.plugin,
          async ({ note, color }) => {
            h.note = note;
            h.color = color;
            await this.plugin.saveHighlightRecord(h);
            await this.onOpen();
          },
          h.note,
          h.color
        ).open();
      };

      const delBtn = btnContainer.createEl("button", { text: "🗑️" });
      delBtn.onclick = async () => {
        await this.plugin.removeHighlightById(h.id);
        this.plugin.removeHighlightElementById(h.id);
        await this.onOpen();
      };
    });
  }

  async onClose() {}
}