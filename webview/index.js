import { openLink, hotKeys, imageParser, getToolbar, autoSymbol, onToolbarClick, createContextMenu, scrollEditor, scrollToFootnote } from "./util.js";
import { applyDefinition, nextValueAfterMarker } from "./footnoteInsert.js";
import { protectTableCurrency } from "./tableCurrency.js";
import { watchComments } from "./commentPreview.js";
import { showLineNumbers } from "./lineNumbers.js";

let state;
function loadConfigs() {
  const elem = document.getElementById('configs')
  try {
    state = JSON.parse(elem.getAttribute('data-config'));
    const { platform } = state;
    document.getElementById('vditor').classList.add(platform)
  } catch (error) {
    console.log('loadConfigFail')
  }
  return state;
}
loadConfigs()

handler.on("open", async (md) => {
  const { config, language } = md;
  addAutoTheme(md.rootPath, config.editorTheme)
  handler.on('theme', theme => {
    loadTheme(md.rootPath, theme)
  })
  let setLineSource = () => {};
  const editor = new Vditor('vditor', {
    value: '',
    _lutePath: md.rootPath + '/lute.min.js',
    cdn: 'https://unpkg.com/vscode-vditor@3.8.19',
    height: document.documentElement.clientHeight,
    outline: {
      enable: config.openOutline,
      position: 'left',
    },
    toolbarConfig: {
      hide: config.hideToolbar
    },
    cache: {
      enable: false,
    },
    mode: 'wysiwyg',
    lang: language == 'zh-cn' ? 'zh_CN' : config.editorLanguage,
    icon: "material",
    tab: '\t',
    preview: {
      theme: {
        path: `${md.rootPath}/css/content-theme`
      },
      markdown: {
        toc: true,
        codeBlockPreview: config.previewCode,
        footnotes: true,
      },
      hljs: {
        style: config.previewCodeHighlight.style,
        lineNumber: config.previewCodeHighlight.showLineNumber
      },
      extPath: md.rootPath,
      math: {
        engine: 'KaTeX',
        "inlineDigit": true
      }
    },
    toolbar: await getToolbar(md.rootPath),
    extPath: md.rootPath,
    input(content) {
      setLineSource(content)
      handler.emit("save", content)
    },
    upload: {
      url: '/image',
      accept: 'image/*',
      handler(files) {
        let reader = new FileReader();
        reader.readAsBinaryString(files[0]);
        reader.onloadend = () => {
          handler.emit("img", reader.result)
        };
      }
    },
    hint: {
      emoji: {},
      extend: hotKeys
    }, after() {
      protectTableCurrency(editor.vditor.lute)
      watchComments(editor.vditor.wysiwyg.element)
      editor.setValue(md.content, true)
      setLineSource = showLineNumbers(editor.vditor.wysiwyg.element, editor.vditor.preview.element, md.content)
      handler.on("update", content => {
        setLineSource(content)
        editor.setValue(content);
      })
      // Citation insert, extension side (docs/webview.md). Vditor's WYSIWYG DOM
      // does not map to markdown offsets, so the caret offset is always null and
      // the marker is placed by Vditor itself.
      handler.on("requestValue", ({ requestId }) => {
        handler.emit("value", { requestId, value: editor.getValue(), cursorOffset: null })
      })
      handler.on("insertFootnote", ({ requestId, marker, definition, definitionInsertOffset }) => {
        try {
          if (typeof editor.insertValue === 'function') {
            editor.insertValue(marker)
          } else {
            editor.setValue(nextValueAfterMarker(editor.getValue(), marker, null))
          }
          const content = applyDefinition(editor.getValue(), definition, definitionInsertOffset)
          editor.setValue(content)
          setLineSource(content)
          // The normal manual-save path: update the TextDocument, then save it,
          // so renumber-on-save puts the new footnote in document order.
          handler.emit("doSave", content)
          handler.emit("inserted", { requestId, ok: true })
        } catch (error) {
          handler.emit("inserted", { requestId, ok: false, error: `${error?.message ?? error}` })
        }
      })
      handler.on("scrollToFootnote", ({ key }) => {
        // Definitions may render a tick after a setValue; retry once.
        if (!scrollToFootnote(key)) setTimeout(() => scrollToFootnote(key), 100);
      })
      openLink()
      onToolbarClick(editor)
    }
  })
  autoSymbol(handler, editor, config);
  createContextMenu(editor)
  imageParser(config.viewAbsoluteLocal)
  scrollEditor(md.scrollTop)
  zoomElement('.vditor-content')
}).emit("init")


function addAutoTheme(rootPath, theme) {
  loadCSS(rootPath, 'base.css')
  loadTheme(rootPath, theme)
}

function loadTheme(rootPath, theme) {
  loadCSS(rootPath, `theme/${theme}.css`)
  document.getElementById('vditor').setAttribute('data-editor-theme', theme)
}

function loadCSS(rootPath, path) {
  const style = document.createElement('link');
  style.rel = "stylesheet";
  style.type = "text/css";
  style.href = `${rootPath}/css/${path}`;
  document.documentElement.appendChild(style)
}