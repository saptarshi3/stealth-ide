import { EditorView, keymap, lineNumbers, highlightActiveLine, highlightActiveLineGutter, highlightSpecialChars, drawSelection, dropCursor, rectangularSelection, crosshairCursor, placeholder } from "@codemirror/view"
import { EditorState } from "@codemirror/state"
import { defaultKeymap, history, historyKeymap, indentWithTab } from "@codemirror/commands"
import { searchKeymap, highlightSelectionMatches } from "@codemirror/search"
import { autocompletion, completionKeymap, closeBrackets, closeBracketsKeymap } from "@codemirror/autocomplete"
import { lintKeymap } from "@codemirror/lint"
import { bracketMatching, defaultHighlightStyle, syntaxHighlighting, foldKeymap, foldGutter, indentOnInput } from "@codemirror/language"
import { cpp } from "@codemirror/lang-cpp"
import { java } from "@codemirror/lang-java"
import { python } from "@codemirror/lang-python"
import { oneDark } from "@codemirror/theme-one-dark"

// --- Stealth Theme (codemirror) ---
const stealthTheme = EditorView.theme({
  "&": {
    color: "#b0b0b0",
    backgroundColor: "transparent",
    height: "100%",
    fontSize: "14px",
    fontFamily: "var(--font-mono)"
  },
  ".cm-content": {
    caretColor: "#ffffff"
  },
  "&.cm-focused .cm-cursor": {
    borderLeftColor: "#ffffff"
  },
  "&.cm-focused .cm-selectionBackground, ::selection": {
    backgroundColor: "rgba(255, 255, 255, 0.1)"
  },
  ".cm-gutters": {
    backgroundColor: "transparent",
    color: "#444",
    border: "none",
    borderRight: "1px solid var(--border-color)",
    paddingRight: "16px"
  },
  ".cm-activeLineGutter": {
    backgroundColor: "transparent",
    color: "#888"
  },
  ".cm-activeLine": {
    backgroundColor: "rgba(255, 255, 255, 0.02)"
  }
}, { dark: true });

// --- Manual Basic Setup ---
const myBasicSetup = [
  lineNumbers(),
  highlightActiveLineGutter(),
  highlightSpecialChars(),
  history(),
  drawSelection(),
  dropCursor(),
  indentOnInput(),
  syntaxHighlighting(defaultHighlightStyle, { fallback: true }),
  bracketMatching(),
  closeBrackets(),
  autocompletion(),
  rectangularSelection(),
  crosshairCursor(),
  highlightActiveLine(),
  highlightSelectionMatches(),
  keymap.of([
    ...closeBracketsKeymap,
    ...defaultKeymap,
    ...searchKeymap,
    ...historyKeymap,
    ...foldKeymap,
    ...completionKeymap,
    ...lintKeymap,
    indentWithTab
  ])
];

// Re-import highlightActiveLineGutter as it was missing in the top import list?
// Wait, I missed importing highlightActiveLineGutter in the ReplacementContent above.
// I will add it to the logical place in the text below or rely on the user to adding it?
// No, I must provide complete valid code.
// I'll add `highlightActiveLineGutter` to the import from @codemirror/view inside the replacement block in my mind? 
// No, I must type it. I'll fix the import line in the content.

// --- Default Templates ---
const TEMPLATES = {
  cpp: `#include <iostream>

int main() {
    // Executive Stealth System v1.0
    // Initializing core protocols...
    std::cout << "CORE: Online" << std::endl;
    std::cout << "Secure link established." << std::endl;
    return 0;
}`,
  c: `#include <stdio.h>

int main() {
    // Executive Stealth System v1.0
    printf("CORE: Online\\n");
    printf("Secure link established.\\n");
    return 0;
}`,
  python: `import sys

def main():
    // Executive Stealth System v1.0
    print("CORE: Online")
    print("Python Runtime: " + sys.version.split()[0])

if __name__ == "__main__":
    main()`,
  java: `public class Main {
    public static void main(String[] args) {
        // Executive Stealth System v1.0
        System.out.println("CORE: Online");
        System.out.println("Secure link established.");
    }
}`
};

// --- Execution API (Local Docker Backend) ---
const API_URL = "http://localhost:3001/execute";

async function executeCode(language, version, code) {
  // We process the request for our custom backend
  const response = await fetch(API_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      language: language,
      code: code,
      input: "" // We don't have an input field in UI yet, send empty string
    })
  });

  if (!response.ok) {
    throw new Error(`Execution Error: ${response.status}`);
  }

  return await response.json();
}

document.addEventListener('DOMContentLoaded', () => {
  const runBtn = document.getElementById('run-btn');
  const scanBeam = document.getElementById('scan-beam');
  const outputPanel = document.getElementById('output-panel');
  const outputContent = document.getElementById('output-content');
  const statusIndicator = document.querySelector('.status-indicator');
  const modeToggle = document.getElementById('mode-toggle');

  // --- Initialize CodeMirror ---
  let currentLang = 'cpp';

  const getExtensions = (lang) => {
    const exts = [
      ...myBasicSetup,
      stealthTheme,
      oneDark
    ];

    switch (lang) {
      case 'cpp': exts.push(cpp()); break;
      case 'c': exts.push(cpp()); break;
      case 'java': exts.push(java()); break;
      case 'python': exts.push(python()); break;
    }
    return exts;
  };

  let editor;
  try {
    editor = new EditorView({
      state: EditorState.create({
        doc: TEMPLATES[currentLang],
        extensions: getExtensions(currentLang)
      }),
      parent: document.getElementById('editor-wrapper')
    });
    console.log("Stealth IDE: Editor initialized successfully");
  } catch (e) {
    console.error("Stealth IDE: Editor initialization FAILED", e);
    document.getElementById('editor-wrapper').innerHTML = `<div style="color: red; padding: 20px;">CRITICAL ERROR: Editor failed to load.<br>${e.message}</div>`;
  }

  const codeBuffers = { ...TEMPLATES };

  // --- Tab Switching ---
  const tabs = document.querySelectorAll('.tab');

  tabs.forEach(tab => {
    tab.addEventListener('click', () => {
      const newLang = tab.getAttribute('data-lang');
      if (newLang === currentLang) return;

      // 1. Save current state
      codeBuffers[currentLang] = editor.state.doc.toString();

      // 2. Update UI
      tabs.forEach(t => t.classList.remove('active'));
      tab.classList.add('active');
      currentLang = newLang;

      // 3. Restore state (or default template)
      const newState = EditorState.create({
        doc: codeBuffers[newLang],
        extensions: getExtensions(newLang)
      });
      editor.setState(newState);
    });
  });

  // --- Toggle Switch (Light/Hacker Mode) ---
  modeToggle.addEventListener('click', () => {
    document.body.classList.toggle('light-mode');
    modeToggle.classList.toggle('active');
    // Note: CodeMirror theme doesn't dynamically switch here yet without re-configuration or compartment.
    // For now, the "Stealth" dark editor stays dark, but the surrounding UI goes light.
  });

  // --- Run Functionality ---
  runBtn.addEventListener('click', async () => {
    if (runBtn.classList.contains('running')) return;

    const code = editor.state.doc.toString();

    // 1. UI State: Running
    runBtn.classList.add('running');
    statusIndicator.className = 'status-indicator';
    statusIndicator.style.background = '';
    statusIndicator.style.boxShadow = '';
    outputPanel.classList.remove('open');
    outputContent.innerHTML = '';

    // 2. Scan Animation
    scanBeam.classList.remove('scanning');
    void scanBeam.offsetWidth;
    scanBeam.classList.add('scanning');

    try {
      // 3. Fake network latency for "weight" (optional, but requested)
      //    But since we are actually doing a network request, we might not need to fake it much.
      //    We'll let the request take its time.
      const startTime = Date.now();

      const result = await executeCode(currentLang, null, code);

      const endTime = Date.now();
      const duration = endTime - startTime;

      // Ensure at least a small delay for the animation to be seen if API is too fast
      if (duration < 1000) await delay(1000 - duration);

      // 4. Show Output
      outputPanel.classList.add('open');

      // Show compile output if any (stderr usually)
      if (result.run.stderr) {
        addLog("COMPILER/RUNTIME WARNING:", 'warn');
        addLog(result.run.stderr, 'err');
      }

      // Show stdout
      if (result.run.stdout) {
        // Split lines for the "streaming" effect
        const lines = result.run.stdout.split('\n');
        for (const line of lines) {
          if (line) {
            await delay(50);
            addLog(line);
          }
        }
      }

      if (!result.run.stdout && !result.run.stderr) {
        addLog("Program exited with code " + result.run.code + " (No output)");
      } else {
        addLog(`> Process exited with code ${result.run.code}`);
      }

      if (result.run.code === 0) {
        statusIndicator.classList.add('success');
      } else {
        statusIndicator.style.background = '#ff4444';
        statusIndicator.style.boxShadow = '0 0 5px #ff4444';
      }

    } catch (err) {
      outputPanel.classList.add('open');
      addLog("EXECUTION FAILED", 'err');
      addLog(err.message, 'err');
      statusIndicator.style.background = '#ff4444';
    } finally {
      runBtn.classList.remove('running');
    }
  });

  function addLog(text, type = 'info') {
    const div = document.createElement('div');
    div.classList.add('log-line');
    if (type === 'err') div.style.color = '#ff6b6b';
    if (type === 'warn') div.style.color = '#e5c07b';

    // Don't prefix pure output with timestamp to keep it clean, maybe only system messages?
    // User requested "clinial speed", "text appears instantly".
    // We'll add timestamps to system messages only or just raw output?
    // User said "The text appears instantly, line by line".

    div.textContent = text;
    outputContent.appendChild(div);
    outputContent.scrollTop = outputContent.scrollHeight;
  }

  function delay(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  // Toggle switch (Visual only)
  modeToggle.addEventListener('click', () => {
    modeToggle.classList.toggle('active');
  });
});
