class SuperListDesktop {
    constructor() {
        this.notes = [];
        this.noteIdCounter = 1;
        this.currentFile = null;
        this.customFileName = null; // User-defined file name
        this.hasUnsavedChanges = false;
        this.autoSaveInterval = null;
        this.searchResults = null;
        this.isSearchActive = false; // now only used for minor UI state
        this.selectedSuggestionIndex = -1;
        this.isDarkMode = false;
        this.lastFocusedNoteId = null; // Track last focused note for shortcuts
        this.autoFocusMode = false; // Auto focus/highlight on note focus
        this.dragSourceId = null;
        this.dragParentId = null;
        
        // Initialize utility classes if available
        if (typeof PerformanceMonitor !== 'undefined') {
            this.performanceMonitor = new PerformanceMonitor();
        }
        if (typeof AccessibilityManager !== 'undefined') {
            this.accessibilityManager = new AccessibilityManager();
        }
        if (typeof KeyboardNavigationManager !== 'undefined') {
            this.keyboardNavigation = new KeyboardNavigationManager(this);
        }
        
        console.log('SuperListDesktop initialized');
        this.init();
    }

    init() {
        this.bindEvents();
        // Restore file name metadata (custom file name and last saved file) before first status update
        this.restoreFileMeta();
        this.render();
        this.updateStatus();
        this.startAutoSave();

        // Load default file if exists
        this.loadDefaultFile();

        // Initialize dark mode from localStorage
        this.initDarkMode();

        // Initialize auto focus mode from localStorage
        this.initAutoFocusMode();

        // Show welcome tip after a short delay
        setTimeout(() => {
            this.showWelcomeTip();
        }, 1500);
    }

    bindEvents() {
        // File operations
        document.getElementById('newBtn').addEventListener('click', () => this.newFile());
        document.getElementById('openBtn').addEventListener('click', () => this.openFile());
        document.getElementById('saveBtn').addEventListener('click', () => this.saveFile());
        // Removed Save As direct button; move under Other menu
        document.getElementById('saveLocalBtn').addEventListener('click', () => this.saveToLocalStorage());

        // File name editing
        document.getElementById('currentFile').addEventListener('click', () => this.editFileName());

        // Note operations
        document.getElementById('addRootBtn').addEventListener('click', () => this.addNote());

        // Expand/Collapse all toggle button
        const expandToggleBtn = document.getElementById('expandToggleBtn');
        if (expandToggleBtn) {
            expandToggleBtn.addEventListener('click', () => this.toggleExpandAll());
        }

        // Dark mode button
        document.getElementById('darkModeBtn').addEventListener('click', () => this.toggleDarkMode());

        // Auto focus mode toggle (if present in UI)
        const autoFocusBtn = document.getElementById('autoFocusModeBtn');
        if (autoFocusBtn) {
            autoFocusBtn.addEventListener('click', () => this.toggleAutoFocusMode());
        }

        // Other menu and items
        const otherBtn = document.getElementById('otherMenuBtn');
        const otherMenu = document.getElementById('otherMenu');
        if (otherBtn && otherMenu) {
            otherBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                otherMenu.classList.toggle('show');
            });
            const attach = (id, handler) => {
                const el = document.getElementById(id);
                if (el) el.addEventListener('click', (ev) => { ev.stopPropagation(); otherMenu.classList.remove('show'); handler(); });
            };
            attach('otherSaveAs', () => this.saveAsFile());
            attach('otherExportGraph', () => this.exportToGraph());
            attach('otherExportMarkdown', () => this.exportToMarkdown());
            attach('otherExportText', () => this.exportToText());
            attach('otherShortcuts', () => this.showShortcuts());
        }

        // Focus mode toggle
        document.getElementById('focusModeBtn').addEventListener('click', () => this.toggleFocusMode());
        
        // Connection status
        document.getElementById('connectionStatus').addEventListener('click', () => this.showStatus());

        // Search functionality
        document.getElementById('searchBtn').addEventListener('click', () => this.performSearch());
        document.getElementById('clearSearchBtn').addEventListener('click', () => this.clearSearch());
        document.getElementById('searchInput').addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                this.performSearch();
                this.hideSuggestions();
            }
            if (e.key === 'Escape') {
                this.clearSearch();
                this.hideSuggestions();
            }
            if (e.key === 'ArrowDown') {
                e.preventDefault();
                this.navigateSuggestions('down');
            }
            if (e.key === 'ArrowUp') {
                e.preventDefault();
                this.navigateSuggestions('up');
            }
        });
        document.getElementById('searchInput').addEventListener('input', (e) => {
            if (e.target.value === '') {
                this.clearSearch();
                this.hideSuggestions();
            } else {
                this.showSuggestions(e.target.value);
            }
        });

        // File input
        document.getElementById('openFile').addEventListener('change', (e) => {
            this.loadFile(e.target.files[0]);
        });

        // Keyboard shortcuts
        document.addEventListener('keydown', (e) => {
            if (e.ctrlKey || e.metaKey) {
                const key = e.key.toLowerCase();
                switch(key) {
                    case 'n':
                        e.preventDefault();
                        this.newFile();
                        break;
                    case 'o':
                        e.preventDefault();
                        this.openFile();
                        break;
                    case 's':
                        e.preventDefault();
                        if (e.shiftKey) {
                            this.saveAsFile();
                        } else {
                            this.saveFile();
                        }
                        break;
                    case 'f':
                        e.preventDefault();
                        // Toggle focus mode with Ctrl+F:
                        // - If a note is currently focused, clear focus mode.
                        // - If no note is focused, open/focus the last focused note (if any),
                        //   otherwise fall back to putting cursor in search.
                        const hasFocusHighlight = document.querySelector('.note-item.focus-highlight') !== null;
                        if (hasFocusHighlight) {
                            // Turn OFF focus mode
                            document.querySelectorAll('.note-item.focus-highlight').forEach(el => {
                                el.classList.remove('focus-highlight');
                            });
                            this.lastFocusedNoteId = null;
                        } else if (this.lastFocusedNoteId) {
                            this.openNote(this.lastFocusedNoteId);
                        } else {
                            const searchInput = document.getElementById('searchInput');
                            if (searchInput) searchInput.focus();
                        }
                        break;
                    case 'q':
                        e.preventDefault();
                        // Ctrl+Q (with or without Shift) converts the currently focused note to a code block
                        this.convertFocusedNoteToCodeBlock();
                        break;
                    case 'enter':
                        e.preventDefault();
                        this.addNote(this.lastFocusedNoteId || null);
                        break;
                    case 'delete':
                        e.preventDefault();
                        this.deleteFocusedNote();
                        break;
                }
            }

            // Focus mode toggle (outside ctrl/meta group)
            if (e.key === 'F11') {
                e.preventDefault();
                this.toggleFocusMode();
            }
            // Alt-based view shortcuts
            if (e.altKey) {
                switch(e.key) {
                    case 'e':
                        e.preventDefault();
                        this.expandAll();
                        break;
                    case 'c':
                        e.preventDefault();
                        this.collapseAll();
                        break;
                    case 'd':
                        e.preventDefault();
                        this.toggleDarkMode();
                        break;
                }
            }
        });

        // Track focus on note textareas and code block textareas
        document.addEventListener('focusin', (e) => {
            const noteContainer = e.target.closest('.note-item');
            if (noteContainer) {
                const id = parseInt(noteContainer.getAttribute('data-id'), 10);
                if (!isNaN(id)) {
                    this.lastFocusedNoteId = id;

                    // Only auto-move focus highlight when Auto Focus Mode is enabled
                    if (this.autoFocusMode) {
                        this.applyFocusHighlight(id);
                    }
                }
            }
        });

        // Prevent accidental close with confirmation
        window.addEventListener('beforeunload', (e) => {
            // Always show confirmation when closing, regardless of save status
            const message = this.hasUnsavedChanges 
                ? 'You have unsaved changes. Are you sure you want to leave?' 
                : 'Are you sure you want to close Super List Desktop?';
            
            e.preventDefault();
            e.returnValue = message; // For older browsers
            return message; // For modern browsers
        });

        // Global click listener: collapse expanded code blocks only when clicking outside any code block container
        document.addEventListener('click', (e) => {
            const insideAnyCodeBlock = e.target.closest('.code-block-container');
            if (!insideAnyCodeBlock) {
                this.collapseAllExpandedCodeBlocks(null);
            }
            
            // If click is completely outside any note item, exit focus mode
            const insideAnyNote = e.target.closest('.note-item');
            if (!insideAnyNote) {
                document.querySelectorAll('.note-item.focus-highlight').forEach(el => {
                    el.classList.remove('focus-highlight');
                });
                this.lastFocusedNoteId = null;
            }
            // Close Other menu if open and click outside
            const menu = document.getElementById('otherMenu');
            const btn = document.getElementById('otherMenuBtn');
            if (menu && btn) {
                const clickedInsideMenu = e.target.closest('#otherMenu') || e.target.closest('#otherMenuBtn');
                if (!clickedInsideMenu) menu.classList.remove('show');
            }
        });
    }

    

    newFile() {
        // Always confirm if there are notes (saved or unsaved)
        if (this.notes.length > 0) {
            const message = this.hasUnsavedChanges 
                ? 'You have unsaved changes. Create new file anyway?' 
                : 'Create a new file? This will clear your current notes.';
            
            if (!confirm(message)) {
                return;
            }
        }

        this.notes = [];
        this.noteIdCounter = 1;
        this.currentFile = null;
        this.customFileName = null; // Reset custom file name
        this.hasUnsavedChanges = false;
        this.render();
        this.updateStatus();
        this.showNotification('New file created');
    }

    openFile() {
        document.getElementById('openFile').click();
    }

    loadFile(file) {
        if (!file) return;

        const reader = new FileReader();
        reader.onload = (e) => {
            try {
                const data = JSON.parse(e.target.result);
                if (Array.isArray(data)) {
                    this.notes = this.ensureNotesHaveStyle(data);
                    this.noteIdCounter = this.getMaxId() + 1;
                    this.currentFile = file.name;
                    this.customFileName = null; // Reset custom file name when loading
                    this.hasUnsavedChanges = false;
                    this.render();
                    this.updateStatus();
                    this.showNotification(`Opened: ${file.name}`);
                } else {
                    throw new Error('Invalid file format');
                }
            } catch (error) {
                this.showNotification('Error opening file: ' + error.message, 'error');
            }
        };
        reader.readAsText(file);
    }

    ensureNotesHaveStyle(notes) {
        return notes.map(note => {
            if (!note.style) {
                note.style = {
                    fontFamily: 'inherit',
                    fontSize: '14px',
                    color: '#333',
                    backgroundColor: 'transparent',
                    fontWeight: 'normal',
                    fontStyle: 'normal',
                    textDecoration: 'none'
                };
            }
            if (note.isCodeBlock && typeof note.isCodeExpanded === 'undefined') {
                note.isCodeExpanded = false;
            }
            if (note.isCodeBlock) {
                if (note.text && note.text.startsWith('// @title:')) {
                    const firstNewline = note.text.indexOf('\n');
                    const titleLine = firstNewline === -1 ? note.text : note.text.substring(0, firstNewline);
                    const extracted = titleLine.replace('// @title:', '').trim() || 'Code Block';
                    note.codeTitle = extracted;
                    note.text = firstNewline === -1 ? '' : note.text.substring(firstNewline + 1);
                }
                if (!note.codeTitle) note.codeTitle = 'Code Block';
            }
            if (note.children && note.children.length > 0) {
                note.children = this.ensureNotesHaveStyle(note.children);
            }
            return note;
        });
    }

    saveFile() {
        // Always generate filename with fresh timestamp for each save
        const now = new Date();
        const year = now.getFullYear();
        const month = String(now.getMonth() + 1).padStart(2, '0');
        const day = String(now.getDate()).padStart(2, '0');
        const hours = String(now.getHours()).padStart(2, '0');
        const minutes = String(now.getMinutes()).padStart(2, '0');
        const seconds = String(now.getSeconds()).padStart(2, '0');
        const timestamp = `${year}-${month}-${day}_${hours}-${minutes}-${seconds}`;
        
        let filename;
        if (this.customFileName) {
            // Always use custom name with fresh timestamp
            filename = `${this.customFileName}_${timestamp}.json`;
        } else {
            // Default name with fresh timestamp
            filename = `super-list-notes_${timestamp}.json`;
        }
        
        this.downloadFile(filename);
    }

    saveAsFile() {
        // Generate a default filename with timestamp
        const now = new Date();
        const year = now.getFullYear();
        const month = String(now.getMonth() + 1).padStart(2, '0');
        const day = String(now.getDate()).padStart(2, '0');
        const hours = String(now.getHours()).padStart(2, '0');
        const minutes = String(now.getMinutes()).padStart(2, '0');
        const seconds = String(now.getSeconds()).padStart(2, '0');
        const timestamp = `${year}-${month}-${day}_${hours}-${minutes}-${seconds}`;
        
        let defaultName;
        if (this.customFileName) {
            defaultName = `${this.customFileName}_${timestamp}.json`;
        } else if (this.currentFile) {
            defaultName = this.currentFile;
        } else {
            defaultName = `super-list-notes_${timestamp}.json`;
        }
        
        const filename = prompt('Enter filename:', defaultName);
        if (filename) {
            const finalFilename = filename.endsWith('.json') ? filename : filename + '.json';
            this.downloadFile(finalFilename);
        }
    }

    editFileName() {
        const currentDisplayName = this.customFileName || this.currentFile || 'Untitled Document';
        const newName = prompt('Enter document name:', currentDisplayName.replace('.json', ''));
        
        if (newName !== null && newName.trim() !== '') {
            this.customFileName = newName.trim();
            this.updateStatus();
            this.markUnsaved();
            this.showNotification(`Document renamed to: ${this.customFileName}`, 'success');
        }
    }

    downloadFile(filename) {
        const dataStr = JSON.stringify(this.notes, null, 2);
        const dataBlob = new Blob([dataStr], {type: 'application/json'});
        const url = URL.createObjectURL(dataBlob);

        const link = document.createElement('a');
        link.href = url;
        link.download = filename;
        link.click();

        URL.revokeObjectURL(url);

        this.currentFile = filename;
        this.hasUnsavedChanges = false;
        this.updateStatus();
        
        // Show save notification with reminder about data directory
        this.showNotification(`Saved: ${filename}`, 'success');
        
        // Show a reminder about moving to data directory after a short delay
        setTimeout(() => {
            this.showDataDirectoryReminder(filename);
        }, 1000);
    }

    exportToGraph() {
        if (this.notes.length === 0) {
            this.showNotification('No notes to export', 'info');
            return;
        }

        // Show export options modal
        this.showGraphExportDialog();
    }

    showGraphExportDialog() {
        const overlay = document.createElement('div');
        overlay.className = 'modal-overlay';
        overlay.innerHTML = `
            <div class="modal-dialog">
                <div class="modal-header">
                    <h3>🕸️ Export to Graph Format</h3>
                    <button class="modal-close" onclick="app.closeGraphDialog()">&times;</button>
                </div>
                <div class="modal-body">
                    <p>Choose the graph format to export your notes:</p>
                    <div class="export-options">
                        <div class="export-option" onclick="app.exportGraph('dot')">
                            <div class="option-icon">🎯</div>
                            <div class="option-content">
                                <h4>Graphviz DOT</h4>
                                <p>Standard graph description language for visualization tools</p>
                            </div>
                        </div>
                        <div class="export-option" onclick="app.exportGraph('mermaid')">
                            <div class="option-icon">🧜‍♀️</div>
                            <div class="option-content">
                                <h4>Mermaid Diagram</h4>
                                <p>Markdown-compatible diagram format for documentation</p>
                            </div>
                        </div>
                        <div class="export-option" onclick="app.exportGraph('cytoscape')">
                            <div class="option-icon">🔬</div>
                            <div class="option-content">
                                <h4>Cytoscape JSON</h4>
                                <p>JSON format for Cytoscape.js graph visualization</p>
                            </div>
                        </div>
                        <div class="export-option" onclick="app.exportGraph('adjacency')">
                            <div class="option-icon">📊</div>
                            <div class="option-content">
                                <h4>Adjacency List</h4>
                                <p>Simple text format showing parent-child relationships</p>
                            </div>
                        </div>
                    </div>
                </div>
                <div class="modal-footer">
                    <button class="btn" onclick="app.closeGraphDialog()">Cancel</button>
                </div>
            </div>
        `;
        
        document.body.appendChild(overlay);
        setTimeout(() => overlay.classList.add('show'), 10);
    }

    closeGraphDialog() {
        const overlay = document.querySelector('.modal-overlay');
        if (overlay) {
            overlay.classList.remove('show');
            setTimeout(() => document.body.removeChild(overlay), 300);
        }
    }

    exportGraph(format) {
        let content = '';
        let filename = '';
        let mimeType = 'text/plain';

        // Generate timestamp with seconds for consistency
        const now = new Date();
        const year = now.getFullYear();
        const month = String(now.getMonth() + 1).padStart(2, '0');
        const day = String(now.getDate()).padStart(2, '0');
        const hours = String(now.getHours()).padStart(2, '0');
        const minutes = String(now.getMinutes()).padStart(2, '0');
        const seconds = String(now.getSeconds()).padStart(2, '0');
        const timestamp = `${year}-${month}-${day}_${hours}-${minutes}-${seconds}`;
        
        const baseName = this.customFileName || (this.currentFile ? this.currentFile.replace('.json', '') : 'super-list-graph');

        switch (format) {
            case 'dot':
                content = this.generateDotFormat();
                filename = `${baseName}-${timestamp}.dot`;
                break;
            case 'mermaid':
                content = this.generateMermaidFormat();
                filename = `${baseName}-${timestamp}.md`;
                break;
            case 'cytoscape':
                content = this.generateCytoscapeFormat();
                filename = `${baseName}-${timestamp}.json`;
                mimeType = 'application/json';
                break;
            case 'adjacency':
                content = this.generateAdjacencyFormat();
                filename = `${baseName}-${timestamp}.txt`;
                break;
        }

        // Download the graph file
        const dataBlob = new Blob([content], {type: mimeType});
        const url = URL.createObjectURL(dataBlob);

        const link = document.createElement('a');
        link.href = url;
        link.download = filename;
        link.click();

        URL.revokeObjectURL(url);
        this.closeGraphDialog();
        this.showNotification(`Graph exported as ${filename}`, 'success');
    }

    generateDotFormat() {
        let dot = 'digraph SuperListNotes {\n';
        dot += '    rankdir=TB;\n';
        dot += '    node [shape=box, style=rounded];\n\n';

        const generateNodeDef = (note) => {
            const cleanText = note.text.replace(/"/g, '\\"').substring(0, 50);
            return `    node_${note.id} [label="${cleanText || 'Untitled'}"];\n`;
        };

        const generateEdges = (notes, parentId = null) => {
            let edges = '';
            notes.forEach(note => {
                if (parentId) {
                    edges += `    node_${parentId} -> node_${note.id};\n`;
                }
                edges += generateEdges(note.children, note.id);
            });
            return edges;
        };

        // Generate node definitions
        const allNodes = this.getAllNodes(this.notes);
        allNodes.forEach(note => {
            dot += generateNodeDef(note);
        });

        dot += '\n';
        // Generate edges
        dot += generateEdges(this.notes);
        dot += '}';

        return dot;
    }

    generateMermaidFormat() {
        let mermaid = '```mermaid\nflowchart TD\n';

        const generateNodes = (notes, parentId = null) => {
            let result = '';
            notes.forEach(note => {
                const cleanText = note.text.replace(/"/g, '\\"').substring(0, 30);
                const nodeText = cleanText || 'Untitled';
                
                if (parentId) {
                    result += `    ${parentId}[${this.findNoteById(parentId).text.substring(0, 30) || 'Untitled'}] --> ${note.id}[${nodeText}]\n`;
                } else {
                    result += `    ${note.id}[${nodeText}]\n`;
                }
                
                result += generateNodes(note.children, note.id);
            });
            return result;
        };

        mermaid += generateNodes(this.notes);
        mermaid += '```\n\n# Super List Notes Graph\n\nGenerated from hierarchical notes structure.';

        return mermaid;
    }

    generateCytoscapeFormat() {
        const nodes = [];
        const edges = [];

        const processNotes = (notes, parentId = null) => {
            notes.forEach(note => {
                // Add node
                nodes.push({
                    data: {
                        id: `node_${note.id}`,
                        label: note.text || 'Untitled',
                        originalId: note.id
                    }
                });

                // Add edge if has parent
                if (parentId) {
                    edges.push({
                        data: {
                            id: `edge_${parentId}_${note.id}`,
                            source: `node_${parentId}`,
                            target: `node_${note.id}`
                        }
                    });
                }

                // Process children
                processNotes(note.children, note.id);
            });
        };

        processNotes(this.notes);

        const cytoscapeData = {
            elements: {
                nodes: nodes,
                edges: edges
            },
            style: [
                {
                    selector: 'node',
                    style: {
                        'background-color': '#007bff',
                        'label': 'data(label)',
                        'text-wrap': 'wrap',
                        'text-max-width': '80px',
                        'color': 'white',
                        'text-valign': 'center',
                        'text-halign': 'center'
                    }
                },
                {
                    selector: 'edge',
                    style: {
                        'width': 2,
                        'line-color': '#ccc',
                        'target-arrow-color': '#ccc',
                        'target-arrow-shape': 'triangle'
                    }
                }
            ],
            layout: {
                name: 'breadthfirst',
                directed: true,
                roots: nodes.filter(n => !edges.some(e => e.data.target === n.data.id)).map(n => n.data.id)
            }
        };

        return JSON.stringify(cytoscapeData, null, 2);
    }

    generateAdjacencyFormat() {
        let output = 'SUPER LIST NOTES - ADJACENCY LIST\n';
        output += '='.repeat(40) + '\n\n';

        const generateList = (notes, level = 0, parentText = 'ROOT') => {
            let result = '';
            const indent = '  '.repeat(level);
            
            notes.forEach((note, index) => {
                const nodeText = note.text || 'Untitled';
                result += `${indent}${note.id}: "${nodeText}"\n`;
                
                if (level === 0) {
                    result += `${indent}    Parent: ROOT\n`;
                } else {
                    result += `${indent}    Parent: ${parentText}\n`;
                }
                
                if (note.children.length > 0) {
                    result += `${indent}    Children: [${note.children.map(child => child.id).join(', ')}]\n`;
                    result += generateList(note.children, level + 1, nodeText);
                } else {
                    result += `${indent}    Children: []\n`;
                }
                
                result += '\n';
            });
            
            return result;
        };

        output += generateList(this.notes);
        output += `\nTotal nodes: ${this.getAllNodes(this.notes).length}\n`;
        output += `Generated: ${new Date().toISOString()}\n`;

        return output;
    }

    getAllNodes(notes) {
        let allNodes = [];
        notes.forEach(note => {
            allNodes.push(note);
            allNodes = allNodes.concat(this.getAllNodes(note.children));
        });
        return allNodes;
    }

    exportToMarkdown() {
        if (this.notes.length === 0) {
            this.showNotification('No notes to export', 'info');
            return;
        }

        const markdown = this.generateMarkdown();
        const fileName = this.customFileName ? `${this.customFileName}.md` : `super-list-notes_${new Date().toISOString().split('T')[0]}.md`;
        this.downloadFile(markdown, fileName, 'text/markdown');
        this.showNotification(`Exported to ${fileName}`, 'success');
    }

    exportToText() {
        if (this.notes.length === 0) {
            this.showNotification('No notes to export', 'info');
            return;
        }

        const text = this.generatePlainText();
        const fileName = this.customFileName ? `${this.customFileName}.txt` : `super-list-notes_${new Date().toISOString().split('T')[0]}.txt`;
        this.downloadFile(text, fileName, 'text/plain');
        this.showNotification(`Exported to ${fileName}`, 'success');
    }

    generateMarkdown() {
        let markdown = `# ${this.customFileName || 'Super List Notes'}\n\n`;
        markdown += `*Generated on ${new Date().toLocaleDateString()} at ${new Date().toLocaleTimeString()}*\n\n`;
        
        const generateMarkdownRecursive = (notes, level = 1) => {
            let content = '';
            notes.forEach(note => {
                const indent = '#'.repeat(Math.min(level, 6));
                const text = note.text || 'Untitled';
                
                // Handle code blocks
                if (note.isCodeBlock) {
                    content += `${indent} ${text}\n\n\`\`\`\n${text}\n\`\`\`\n\n`;
                } else {
                    content += `${indent} ${text}\n\n`;
                }
                
                if (note.children && note.children.length > 0) {
                    content += generateMarkdownRecursive(note.children, level + 1);
                }
            });
            return content;
        };

        markdown += generateMarkdownRecursive(this.notes);
        
        // Add statistics
        const totalNotes = this.getAllNodes(this.notes).length;
        markdown += `\n---\n\n**Statistics:**\n- Total notes: ${totalNotes}\n- Export date: ${new Date().toISOString()}\n`;
        
        return markdown;
    }

    generatePlainText() {
        let text = `${this.customFileName || 'SUPER LIST NOTES'}\n`;
        text += '='.repeat(text.split('\n')[0].length) + '\n\n';
        text += `Generated: ${new Date().toLocaleString()}\n\n`;
        
        const generateTextRecursive = (notes, level = 0) => {
            let content = '';
            notes.forEach((note, index) => {
                const indent = '  '.repeat(level);
                const bullet = level === 0 ? `${index + 1}.` : '•';
                const text = note.text || 'Untitled';
                
                content += `${indent}${bullet} ${text}\n`;
                
                if (note.children && note.children.length > 0) {
                    content += generateTextRecursive(note.children, level + 1);
                }
            });
            return content;
        };

        text += generateTextRecursive(this.notes);
        
        // Add statistics
        const totalNotes = this.getAllNodes(this.notes).length;
        text += `\n${'='.repeat(50)}\n`;
        text += `Total notes: ${totalNotes}\n`;
        text += `Generated: ${new Date().toISOString()}\n`;
        
        return text;
    }

    toggleFocusMode() {
        const body = document.body;
        const isInFocusMode = body.classList.contains('focus-mode');
        
        if (isInFocusMode) {
            body.classList.remove('focus-mode');
            this.showNotification('Focus mode disabled', 'info');
        } else {
            body.classList.add('focus-mode');
            this.showNotification('Focus mode enabled - Press F11 to exit', 'info');
        }
    }

    showStatus() {
        const totalNotes = this.getAllNodes(this.notes).length;
        const hasUnsaved = this.hasUnsavedChanges;
        const lastSaveTime = document.getElementById('lastSaved').textContent;
        
        const statusMessage = `
Status: Online ✅
Notes: ${totalNotes}
Unsaved changes: ${hasUnsaved ? 'Yes' : 'No'}
Last saved: ${lastSaveTime}
Auto-save: Every 5 seconds
Storage: Browser localStorage
        `.trim();
        
        this.showNotification(statusMessage, 'info', 5000);
    }

    loadDefaultFile() {
        // Try to load from localStorage as fallback
        try {
            const saved = localStorage.getItem('super-list-desktop-notes');
            if (saved) {
                const data = JSON.parse(saved);
                this.notes = this.ensureNotesHaveStyle(data);
                this.noteIdCounter = this.getMaxId() + 1;
                this.render();
                this.updateStatus();
                console.log('Loaded', this.notes.length, 'notes from localStorage');
                document.getElementById('lastSaved').textContent = 'Loaded from auto-save';
            } else {
                console.log('No saved notes found in localStorage');
                document.getElementById('lastSaved').textContent = 'No saved data';
            }
        } catch (error) {
            console.error('Error loading saved notes:', error);
            this.showNotification('Error loading saved notes', 'error');
            document.getElementById('lastSaved').textContent = 'Load error';
        }
    }

    startAutoSave() {
        this.autoSaveInterval = setInterval(() => {
            if (this.hasUnsavedChanges && this.notes.length > 0) {
                try {
                    localStorage.setItem('super-list-desktop-notes', JSON.stringify(this.notes));
                    document.getElementById('lastSaved').textContent = 'Auto-saved: ' + new Date().toLocaleTimeString();
                    // Don't mark as saved for auto-save, keep the unsaved indicator for manual save
                } catch (error) {
                    console.error('Auto-save failed:', error);
                    this.showNotification('Auto-save failed', 'error');
                }
            }
        }, 5000); // Auto-save every 5 seconds (reduced from 10)
    }

    addNote(parentId = null, text = '') {
        try {
            const note = {
                id: this.noteIdCounter++,
                text: text || '',
                children: [],
                collapsed: false,
                parentId: parentId,
                isCodeBlock: false,
                isCodeExpanded: false,
                codeTitle: null,
                style: {
                    fontFamily: 'inherit',
                    fontSize: '14px',
                    color: '#333',
                    backgroundColor: 'transparent',
                    fontWeight: 'normal',
                    fontStyle: 'normal',
                    textDecoration: 'none'
                }
            };

            if (parentId) {
                const parent = this.findNoteById(parentId);
                if (parent) {
                    parent.children.push(note);
                } else {
                    console.error('Parent note not found:', parentId);
                    this.showNotification('Error: Parent note not found', 'error');
                    return null;
                }
            } else {
                this.notes.push(note);
            }

            this.markUnsaved();
            this.render();
            this.focusNote(note.id);
            return note;
        } catch (error) {
            console.error('Error adding note:', error);
            this.showNotification('Error adding note', 'error');
            return null;
        }
    }

    deleteNote(id) {
        if (confirm('Delete this note and all its children?')) {
            this.notes = this.removeNoteRecursive(this.notes, id);
            this.markUnsaved();
            this.render();
        }
    }

    sortChildren(id) {
        const note = this.findNoteById(id);
        if (note && note.children.length > 0) {
            if (confirm(`Sort ${note.children.length} child notes alphabetically?`)) {
                note.children.sort((a, b) => a.text.toLowerCase().localeCompare(b.text.toLowerCase()));
                this.markUnsaved();
                this.render();
                this.showNotification(`Sorted ${note.children.length} child notes alphabetically`);
            }
        } else {
            this.showNotification('No children to sort', 'info');
        }
    }

    toggleCodeBlock(id) {
        const note = this.findNoteById(id);
        if (note) {
            note.isCodeBlock = !note.isCodeBlock;
            // When converting to code block, auto-expand for editing; when reverting, ensure collapsed
            if (note.isCodeBlock) {
                note.isCodeExpanded = true;
                if (!note.codeTitle) note.codeTitle = 'Code Block';
            } else {
                note.isCodeExpanded = false;
                note.codeTitle = null;
            }
            this.markUnsaved();
            this.render();
            if (note.isCodeBlock) {
                // Focus textarea after render
                setTimeout(() => {
                    const textarea = document.querySelector(`[data-id="${note.id}"] .code-block-textarea`);
                    if (textarea) textarea.focus();
                }, 60);
            }
            this.showNotification(
                note.isCodeBlock ? 'Note converted to code block' : 'Note converted to regular text',
                'success'
            );
        }
    }

    // Convert currently focused note (if any) to a code block (used by Ctrl+Q shortcut)
    convertFocusedNoteToCodeBlock() {
        let id = null;
        const active = document.activeElement;
        if (active) {
            const container = active.closest('.note-item');
            if (container) {
                id = parseInt(container.getAttribute('data-id'), 10);
            }
        }
        // Fallback to lastFocusedNoteId if activeElement not inside a note
        if (!id && this.lastFocusedNoteId) {
            id = this.lastFocusedNoteId;
        }
        if (!id) {
            this.showNotification('Select or focus a note first', 'info');
            return;
        }
        if (isNaN(id)) return;
        const note = this.findNoteById(id);
        if (!note) return;
        if (note.isCodeBlock) {
            // Already a code block; just ensure expanded and focused
            if (!note.isCodeExpanded) this.expandCodeBlock(id);
            setTimeout(() => {
                const textarea = document.querySelector(`[data-id="${id}"] .code-block-textarea`);
                if (textarea) textarea.focus();
            }, 50);
            this.showNotification('Already a code block', 'info');
            return;
        }
        note.isCodeBlock = true;
        note.isCodeExpanded = true;
        if (!note.codeTitle) note.codeTitle = 'Code Block';
        this.markUnsaved();
        this.render();
        setTimeout(() => {
            const textarea = document.querySelector(`[data-id="${id}"] .code-block-textarea`);
            if (textarea) textarea.focus();
        }, 60);
        this.showNotification('Converted to code block (Ctrl+Q)', 'success');
    }

    // Delete the currently focused note using tracked focus id
    deleteFocusedNote() {
        if (!this.lastFocusedNoteId) {
            this.showNotification('No focused note to delete', 'info');
            return;
        }
        this.deleteNote(this.lastFocusedNoteId);
    }

    expandCodeBlock(id) {
        const note = this.findNoteById(id);
        if (!note || !note.isCodeBlock) return;
        note.isCodeExpanded = true;
        this.render();
        setTimeout(() => {
            const textarea = document.querySelector(`[data-id="${id}"] .code-block-textarea`);
            if (textarea) textarea.focus();
            if (textarea) this.autoGrowCodeBlock(id, textarea);
        }, 50);
    }

    collapseCodeBlock(id) {
        const note = this.findNoteById(id);
        if (!note || !note.isCodeBlock) return;
        if (note.isCodeExpanded) {
            note.isCodeExpanded = false;
            this.render();
        }
    }

    collapseAllExpandedCodeBlocks(exceptElement) {
        let changed = false;
        const recurse = (nodes) => {
            nodes.forEach(n => {
                if (n.isCodeBlock && n.isCodeExpanded) {
                    if (exceptElement && exceptElement.closest(`[data-id="${n.id}"]`)) return;
                    n.isCodeExpanded = false;
                    changed = true;
                }
                if (n.children && n.children.length) recurse(n.children);
            });
        };
        recurse(this.notes);
        if (changed) this.render();
    }

    // Toggle expansion/collapse on single click (anywhere except textarea); double-click on title triggers rename only
    toggleCodeBlockSize(id, event) {
        const note = this.findNoteById(id);
        if (!note || !note.isCodeBlock) return;
        const isTitle = !!event.target.closest('.code-block-title');
        const isTextarea = !!event.target.closest('.code-block-textarea');
        // Double click on title -> rename handled separately, skip toggle
        if (isTitle && event.detail === 2) return;
        // Ignore clicks inside textarea
        if (event.target.closest('.code-block-textarea')) return;
        // For single click (detail===1) including on title, toggle expand/collapse
        if (event.detail !== 1) return; // safety: only act on first click
        if (!note.isCodeExpanded) {
            this.expandCodeBlock(id);
        } else {
            this.collapseCodeBlock(id);
        }
    }

    autoGrowCodeBlock(id, el) {
        try {
            if (!el) return;
            el.style.height = 'auto';
            // Add a small extra padding
            el.style.height = (el.scrollHeight + 2) + 'px';
            // Persist text live while typing
            const note = this.findNoteById(id);
            if (note) {
                note.text = el.value;
                this.markUnsaved();
            }
        } catch (err) {
            console.error('autoGrowCodeBlock error', err);
        }
    }

    // Auto-grow for regular note (non-code) multiline editing
    autoGrowNote(id, el) {
        if (!el) return;
        el.style.height = 'auto';
        el.style.height = (el.scrollHeight + 2) + 'px';
        const note = this.findNoteById(id);
        if (note) {
            note.text = el.value;
            this.markUnsaved();
        }
    }

    extractCodeBlockTitle(note) {
        if (!note || !note.isCodeBlock) return '';
        return note.codeTitle || 'Code Block';
    }

    editCodeBlockTitle(id) {
        const note = this.findNoteById(id);
        if (!note || !note.isCodeBlock) return;
        const currentTitle = note.codeTitle || 'Code Block';
        const newTitle = prompt('Enter code block title:', currentTitle);
        if (newTitle === null) return; // cancelled
        note.codeTitle = (newTitle.trim() || 'Code Block');
        this.markUnsaved();
        this.render();
    }

    moveNote(id) {
        const noteToMove = this.findNoteById(id);
        if (!noteToMove) return;

        // Get all possible destination notes (excluding the note itself and its descendants)
        const destinations = this.getAvailableDestinations(id);
        
        if (destinations.length === 0) {
            this.showNotification('No available destinations to move this note', 'info');
            return;
        }

        // Create a selection dialog
        this.showMoveDialog(id, destinations);
    }

    getAvailableDestinations(excludeId) {
        const destinations = [{ id: null, text: '📁 Root Level', path: 'Root' }];
        
        const collectDestinations = (notes, path = []) => {
            notes.forEach(note => {
                if (note.id !== excludeId && !this.isDescendantOf(note.id, excludeId)) {
                    destinations.push({
                        id: note.id,
                        text: note.text || 'Untitled',
                        path: path.length > 0 ? path.join(' > ') + ' > ' + (note.text || 'Untitled') : note.text || 'Untitled'
                    });
                    if (note.children.length > 0) {
                        collectDestinations(note.children, [...path, note.text || 'Untitled']);
                    }
                }
            });
        };

        collectDestinations(this.notes);
        return destinations;
    }

    isDescendantOf(potentialChild, potentialParent) {
        const checkDescendants = (notes) => {
            for (let note of notes) {
                if (note.id === potentialChild) return true;
                if (checkDescendants(note.children)) return true;
            }
            return false;
        };

        const parentNote = this.findNoteById(potentialParent);
        if (!parentNote) return false;
        return checkDescendants(parentNote.children);
    }

    showMoveDialog(noteId, destinations) {
        const noteToMove = this.findNoteById(noteId);
        const noteText = noteToMove.text || 'Untitled';
        
        // Create modal overlay
        const overlay = document.createElement('div');
        overlay.className = 'modal-overlay';
        overlay.innerHTML = `
            <div class="modal-dialog move-dialog">
                <div class="modal-header">
                    <h3>📦 Move Note: "${noteText.substring(0, 30)}${noteText.length > 30 ? '...' : ''}"</h3>
                    <button class="modal-close" onclick="app.closeMoveDialog()">&times;</button>
                </div>
                <div class="modal-body">
                    <p>Select a destination folder:</p>
                    <div class="destination-tree" id="destinationTree">
                        ${this.renderDestinationTree(noteId)}
                    </div>
                </div>
                <div class="modal-footer">
                    <button class="btn" onclick="app.closeMoveDialog()">Cancel</button>
                </div>
            </div>
        `;
        
        document.body.appendChild(overlay);
        setTimeout(() => overlay.classList.add('show'), 10);
    }

    renderDestinationTree(excludeNoteId) {
        // First, add root level option
        let treeHTML = `
            <div class="tree-item root-item" onclick="app.performMove(${excludeNoteId}, null)">
                <span class="tree-icon">📁</span>
                <span class="tree-text">Root Level</span>
                <span class="tree-description">Move to top level</span>
            </div>
        `;
        
        // Then add the hierarchical tree
        treeHTML += this.renderTreeLevel(this.notes, excludeNoteId, 0);
        
        return treeHTML;
    }

    renderTreeLevel(notes, excludeNoteId, level) {
        let html = '';
        
        notes.forEach(note => {
            // Skip the note being moved and its descendants
            if (note.id === excludeNoteId || this.isDescendantOf(note.id, excludeNoteId)) {
                return;
            }
            
            const hasChildren = note.children && note.children.length > 0;
            const indent = level * 20;
            const noteText = note.text || 'Untitled';
            const shortText = noteText.length > 40 ? noteText.substring(0, 40) + '...' : noteText;
            
            html += `
                <div class="tree-item" style="padding-left: ${indent}px;">
                    <div class="tree-node" data-note-id="${note.id}" data-level="${level}">
                        ${hasChildren ? `
                            <button class="tree-toggle" onclick="app.toggleTreeNode(${note.id})" data-expanded="false">
                                ▶️
                            </button>
                        ` : `
                            <span class="tree-spacer">📄</span>
                        `}
                        <span class="tree-icon">${hasChildren ? '📁' : '📄'}</span>
                        <span class="tree-text" onclick="app.performMove(${excludeNoteId}, ${note.id})" title="${noteText}">
                            ${shortText}
                        </span>
                    </div>
                    ${hasChildren ? `
                        <div class="tree-children" id="tree-children-${note.id}" style="display: none;">
                            ${this.renderTreeLevel(note.children, excludeNoteId, level + 1)}
                        </div>
                    ` : ''}
                </div>
            `;
        });
        
        return html;
    }

    toggleTreeNode(noteId) {
        const toggle = document.querySelector(`[data-note-id="${noteId}"] .tree-toggle`);
        const children = document.getElementById(`tree-children-${noteId}`);
        
        if (!toggle || !children) return;
        
        const isExpanded = toggle.getAttribute('data-expanded') === 'true';
        
        if (isExpanded) {
            // Collapse
            toggle.textContent = '▶️';
            toggle.setAttribute('data-expanded', 'false');
            children.style.display = 'none';
        } else {
            // Expand
            toggle.textContent = '🔽';
            toggle.setAttribute('data-expanded', 'true');
            children.style.display = 'block';
        }
    }

    closeMoveDialog() {
        const overlay = document.querySelector('.modal-overlay');
        if (overlay) {
            overlay.classList.remove('show');
            setTimeout(() => document.body.removeChild(overlay), 300);
        }
    }

    performMove(noteId, newParentId) {
        const noteToMove = this.findNoteById(noteId);
        if (!noteToMove) return;

        // Remove note from current location
        this.notes = this.removeNoteRecursive(this.notes, noteId);

        // Update parent reference
        noteToMove.parentId = newParentId;

        // Add note to new location
        if (newParentId === null) {
            this.notes.push(noteToMove);
        } else {
            const newParent = this.findNoteById(newParentId);
            if (newParent) {
                newParent.children.push(noteToMove);
            }
        }

        this.markUnsaved();
        this.render();
        this.closeMoveDialog();
        
        const parentName = newParentId === null ? 'root level' : this.findNoteById(newParentId).text || 'untitled note';
        this.showNotification(`Note moved to ${parentName}`);
    }

    styleNote(id) {
        const note = this.findNoteById(id);
        if (!note) return;

        // Ensure note has style object
        if (!note.style) {
            note.style = {
                fontFamily: 'inherit',
                fontSize: '14px',
                color: '#333',
                backgroundColor: 'transparent',
                fontWeight: 'normal',
                fontStyle: 'normal',
                textDecoration: 'none'
            };
        }

        this.showStyleDialog(id, note.style);
    }

    showStyleDialog(noteId, currentStyle) {
        const note = this.findNoteById(noteId);
        const noteText = note.text || 'Untitled';
        
        const overlay = document.createElement('div');
        overlay.className = 'modal-overlay';
        overlay.innerHTML = `
            <div class="modal-dialog style-dialog">
                <div class="modal-header">
                    <h3>🎨 Style Note: "${noteText.substring(0, 30)}${noteText.length > 30 ? '...' : ''}"</h3>
                    <button class="modal-close" onclick="app.closeStyleDialog()">&times;</button>
                </div>
                <div class="modal-body">
                    <div class="style-preview">
                        <label>Preview:</label>
                        <div class="preview-text" id="stylePreview" style="${this.styleObjectToString(currentStyle)}">
                            ${noteText || 'Sample text'}
                        </div>
                    </div>
                    
                    <div class="style-controls">
                        <div class="style-group">
                            <label for="fontFamily">Font Family:</label>
                            <select id="fontFamily" onchange="app.updateStylePreview()">
                                <option value="inherit" ${currentStyle.fontFamily === 'inherit' ? 'selected' : ''}>Default</option>
                                <option value="Arial, sans-serif" ${currentStyle.fontFamily === 'Arial, sans-serif' ? 'selected' : ''}>Arial</option>
                                <option value="'Times New Roman', serif" ${currentStyle.fontFamily === "'Times New Roman', serif" ? 'selected' : ''}>Times New Roman</option>
                                <option value="'Courier New', monospace" ${currentStyle.fontFamily === "'Courier New', monospace" ? 'selected' : ''}>Courier New</option>
                                <option value="Georgia, serif" ${currentStyle.fontFamily === 'Georgia, serif' ? 'selected' : ''}>Georgia</option>
                                <option value="Verdana, sans-serif" ${currentStyle.fontFamily === 'Verdana, sans-serif' ? 'selected' : ''}>Verdana</option>
                            </select>
                        </div>

                        <div class="style-group">
                            <label for="fontSize">Font Size:</label>
                            <select id="fontSize" onchange="app.updateStylePreview()">
                                <option value="10px" ${currentStyle.fontSize === '10px' ? 'selected' : ''}>10px</option>
                                <option value="12px" ${currentStyle.fontSize === '12px' ? 'selected' : ''}>12px</option>
                                <option value="14px" ${currentStyle.fontSize === '14px' ? 'selected' : ''}>14px</option>
                                <option value="16px" ${currentStyle.fontSize === '16px' ? 'selected' : ''}>16px</option>
                                <option value="18px" ${currentStyle.fontSize === '18px' ? 'selected' : ''}>18px</option>
                                <option value="20px" ${currentStyle.fontSize === '20px' ? 'selected' : ''}>20px</option>
                                <option value="24px" ${currentStyle.fontSize === '24px' ? 'selected' : ''}>24px</option>
                            </select>
                        </div>

                        <div class="style-group">
                            <label for="textColor">Text Color:</label>
                            <input type="color" id="textColor" value="${this.colorToHex(currentStyle.color)}" onchange="app.updateStylePreview()">
                            <div class="palette-label">Suggested Text</div>
                            <div class="color-palette" id="textColorPalette">
                                ${this.buildColorSwatches('text', [
                                    '#222222','#444444','#555555','#666666','#0077aa','#005f73','#6f42c1','#8b5cf6','#c026d3','#e11d48'
                                ])}
                            </div>
                        </div>

                        <div class="style-group">
                            <label for="backgroundColor">Background:</label>
                            <input type="color" id="backgroundColor" value="${this.colorToHex(currentStyle.backgroundColor)}" onchange="app.updateStylePreview()">
                            <div class="palette-label">Suggested Background</div>
                            <div class="color-palette" id="bgColorPalette">
                                ${(() => {
                                    const lightSet = [
                                        '#ffffff','#f8fafc','#f1f5f9','#eef2ff','#fdf2fb','#fff7ed','#fefce8','#e0f2fe','#e6fffa','#f0fdf4'
                                    ];
                                    const darkSet = [
                                        '#1e1e2e','#242933','#1f2937','#27364a','#2d3748','#334155','#374151','#312e81','#3b4252','#422b3a','#2b3a42','#2a3b2e'
                                    ];
                                    const palette = document.body.classList.contains('dark-mode') ? darkSet : lightSet;
                                    return app.buildColorSwatches('background', palette);
                                })()}
                            </div>
                        </div>

                        <div class="style-group">
                            <label>Text Style:</label>
                            <div class="style-checkboxes">
                                <label class="checkbox-label">
                                    <input type="checkbox" id="boldText" ${currentStyle.fontWeight === 'bold' ? 'checked' : ''} onchange="app.updateStylePreview()">
                                    <strong>Bold</strong>
                                </label>
                                <label class="checkbox-label">
                                    <input type="checkbox" id="italicText" ${currentStyle.fontStyle === 'italic' ? 'checked' : ''} onchange="app.updateStylePreview()">
                                    <em>Italic</em>
                                </label>
                                <label class="checkbox-label">
                                    <input type="checkbox" id="underlineText" ${currentStyle.textDecoration.includes('underline') ? 'checked' : ''} onchange="app.updateStylePreview()">
                                    <u>Underline</u>
                                </label>
                            </div>
                        </div>
                    </div>
                </div>
                <div class="modal-footer">
                    <button class="btn" onclick="app.resetNoteStyle(${noteId})">Reset</button>
                    <button class="btn" onclick="app.closeStyleDialog()">Cancel</button>
                    <button class="btn primary" onclick="app.applyNoteStyle(${noteId})">Apply</button>
                </div>
            </div>
        `;
        
        document.body.appendChild(overlay);
        setTimeout(() => overlay.classList.add('show'), 10);
    }

    buildColorSwatches(type, colors) {
        return colors.map(c => `<div class="color-swatch" style="background:${c}" onclick="app.selectSuggestedColor('${type}','${c}')" title="${c}"></div>`).join('');
    }

    selectSuggestedColor(type, color) {
        if (type === 'text') {
            const input = document.getElementById('textColor');
            if (input) input.value = color;
            this.updateStylePreview();
            this.markSelectedSwatch('textColorPalette', color);
        } else if (type === 'background') {
            const input = document.getElementById('backgroundColor');
            if (input) input.value = color;
            this.updateStylePreview();
            this.markSelectedSwatch('bgColorPalette', color);
        }
    }

    markSelectedSwatch(paletteId, color) {
        const palette = document.getElementById(paletteId);
        if (!palette) return;
        palette.querySelectorAll('.color-swatch').forEach(el => {
            if (el.style.background.toLowerCase() === color.toLowerCase()) {
                el.classList.add('selected');
            } else {
                el.classList.remove('selected');
            }
        });
    }

    updateStylePreview() {
        const preview = document.getElementById('stylePreview');
        if (!preview) return;

        const style = this.getCurrentStyleFromDialog();
        preview.style.cssText = this.styleObjectToString(style);
    }

    getCurrentStyleFromDialog() {
        return {
            fontFamily: document.getElementById('fontFamily').value,
            fontSize: document.getElementById('fontSize').value,
            color: document.getElementById('textColor').value,
            backgroundColor: document.getElementById('backgroundColor').value,
            fontWeight: document.getElementById('boldText').checked ? 'bold' : 'normal',
            fontStyle: document.getElementById('italicText').checked ? 'italic' : 'normal',
            textDecoration: document.getElementById('underlineText').checked ? 'underline' : 'none'
        };
    }

    applyNoteStyle(noteId) {
        const note = this.findNoteById(noteId);
        if (!note) return;

        note.style = this.getCurrentStyleFromDialog();
        this.markUnsaved();
        this.render();
        this.closeStyleDialog();
        this.showNotification('Note style applied');
    }

    resetNoteStyle(noteId) {
        const note = this.findNoteById(noteId);
        if (!note) return;

        note.style = {
            fontFamily: 'inherit',
            fontSize: '14px',
            color: '#333',
            backgroundColor: 'transparent',
            fontWeight: 'normal',
            fontStyle: 'normal',
            textDecoration: 'none'
        };

        this.markUnsaved();
        this.render();
        this.closeStyleDialog();
        this.showNotification('Note style reset');
    }

    closeStyleDialog() {
        const overlay = document.querySelector('.modal-overlay');
        if (overlay) {
            overlay.classList.remove('show');
            setTimeout(() => document.body.removeChild(overlay), 300);
        }
    }

    styleObjectToString(styleObj) {
        return Object.entries(styleObj)
            .map(([key, value]) => `${key.replace(/([A-Z])/g, '-$1').toLowerCase()}: ${value}`)
            .join('; ');
    }

    colorToHex(color) {
        if (!color || color === 'transparent') return '#ffffff';
        if (color.startsWith('#')) return color;
        if (color.startsWith('rgb')) {
            const matches = color.match(/\d+/g);
            if (matches) {
                const r = parseInt(matches[0]).toString(16).padStart(2, '0');
                const g = parseInt(matches[1]).toString(16).padStart(2, '0');
                const b = parseInt(matches[2]).toString(16).padStart(2, '0');
                return `#${r}${g}${b}`;
            }
        }
        // Default colors
        const colorMap = {
            'black': '#000000',
            'white': '#ffffff',
            'red': '#ff0000',
            'green': '#008000',
            'blue': '#0000ff',
            '#333': '#333333'
        };
        return colorMap[color] || '#333333';
    }

    removeNoteRecursive(notes, id) {
        return notes.filter(note => {
            if (note.id === id) {
                return false;
            }
            note.children = this.removeNoteRecursive(note.children, id);
            return true;
        });
    }

    toggleCollapse(id) {
        const note = this.findNoteById(id);
        if (note) {
            note.collapsed = !note.collapsed;
            this.markUnsaved();
            
            // If we're in search mode, also update the search results
            if (this.isSearchActive && this.searchResults) {
                this.updateSearchResultsCollapse(this.searchResults, id, note.collapsed);
            }
            
            this.render();
        }
    }

    updateSearchResultsCollapse(searchResults, noteId, collapsed) {
        searchResults.forEach(result => {
            if (result.id === noteId) {
                result.collapsed = collapsed;
            }
            if (result.children && result.children.length > 0) {
                this.updateSearchResultsCollapse(result.children, noteId, collapsed);
            }
        });
    }

    updateNoteText(id, text) {
        try {
            const note = this.findNoteById(id);
            if (note) {
                note.text = text;
                this.markUnsaved();
            } else {
                console.error('Note not found for ID:', id);
            }
        } catch (error) {
            console.error('Error updating note text:', error);
            this.showNotification('Error updating note', 'error');
        }
    }

    performSearch() {
        const searchTerm = document.getElementById('searchInput').value.toLowerCase().trim();
        if (!searchTerm) return;

        // Clear any previous search highlight
        this.clearSearchHighlights();

        // Find all matching notes in the existing tree (no separate result view)
        const matches = [];
        const collectMatches = (notes) => {
            notes.forEach(note => {
                if ((note.text || '').toLowerCase().includes(searchTerm)) {
                    matches.push(note.id);
                    // Ensure this note and its parents are expanded so context is visible
                    this.expandNoteAndParents(note.id);
                }
                if (note.children && note.children.length) collectMatches(note.children);
            });
        };
        collectMatches(this.notes);

        // Re-render to make sure expansion changes are applied
        this.render();

        // Apply CSS highlighting to matched notes in the main view
        matches.forEach(id => {
            const el = document.querySelector(`[data-id="${id}"]`);
            if (el) el.classList.add('search-hit');
        });

        this.isSearchActive = true;
        document.getElementById('clearSearchBtn').style.display = 'inline-block';

        const resultCount = matches.length;
        this.showNotification(`Found ${resultCount} result${resultCount !== 1 ? 's' : ''} for "${searchTerm}"`);

        // Scroll to the first match and visually emphasize it
        if (matches.length > 0) {
            const firstId = matches[0];
            this.scrollToNote(firstId);
            this.applyFocusHighlight(firstId);
        }
    }

    clearSearch() {
        document.getElementById('searchInput').value = '';
        document.getElementById('clearSearchBtn').style.display = 'none';
        this.isSearchActive = false;
        this.clearSearchHighlights();
        this.render();
        this.showNotification('Search cleared');
    }

    clearSearchHighlights() {
        document.querySelectorAll('.note-item.search-hit').forEach(el => {
            el.classList.remove('search-hit');
        });
    }

    searchNotes(notes, searchTerm) {
        const results = [];

        notes.forEach(note => {
            const noteMatches = (note.text || '').toLowerCase().includes(searchTerm);
            const childResults = this.searchNotes(note.children || [], searchTerm);

            if (noteMatches || childResults.length > 0) {
                // When a note matches, keep its full subtree so the user
                // can expand and see all subnotes, not only the ones that match.
                // We still mark which children matched for highlighting.

                // Build a lookup of ids that appear in childResults (matched branch)
                const matchedIds = new Set();
                const collectMatchedIds = (nodes) => {
                    nodes.forEach(n => {
                        matchedIds.add(n.id);
                        if (n.children && n.children.length) collectMatchedIds(n.children);
                    });
                };
                collectMatchedIds(childResults);

                // Clone original children but propagate `highlighted` flag
                const cloneWithHighlight = (children) => {
                    return (children || []).map(c => {
                        const cloned = {
                            ...c,
                            highlighted: matchedIds.has(c.id) || ((c.text || '').toLowerCase().includes(searchTerm)),
                            collapsed: false
                        };
                        if (c.children && c.children.length) {
                            cloned.children = cloneWithHighlight(c.children);
                        }
                        return cloned;
                    });
                };

                const childrenForResult = noteMatches
                    ? cloneWithHighlight(note.children)
                    : childResults;

                results.push({
                    ...note,
                    children: childrenForResult,
                    highlighted: noteMatches,
                    collapsed: false // Always expand notes that contain search results
                });
            }
        });

        return results;
    }

    countSearchResults(searchResults) {
        if (!searchResults) return 0;
        
        let count = 0;
        searchResults.forEach(result => {
            if (result.highlighted) count++;
            count += this.countSearchResults(result.children);
        });
        
        return count;
    }

    findNoteById(id) {
        const findInArray = (notes) => {
            for (let note of notes) {
                if (note.id === id) return note;
                const found = findInArray(note.children);
                if (found) return found;
            }
            return null;
        };
        return findInArray(this.notes);
    }

    getMaxId() {
        let maxId = 0;
        const checkArray = (notes) => {
            notes.forEach(note => {
                if (note.id > maxId) maxId = note.id;
                checkArray(note.children);
            });
        };
        checkArray(this.notes);
        return maxId;
    }

    markUnsaved() {
        this.hasUnsavedChanges = true;
        this.updateStatus();
        console.log('Document marked as unsaved. Total notes:', this.notes.length);
    }

    updateStatus() {
        const saveStatus = document.getElementById('saveStatus');
        const currentFile = document.getElementById('currentFile');
        const noteCount = document.getElementById('noteCount');
        const wordCount = document.getElementById('wordCount');

        saveStatus.textContent = this.hasUnsavedChanges ? '●' : '○';
        saveStatus.className = this.hasUnsavedChanges ? 'save-status' : 'save-status saved';

        // Display custom file name if set, otherwise current file or default
        const displayName = this.customFileName || this.currentFile || 'Untitled Document';
        currentFile.textContent = displayName.replace('.json', '');
        // Persist file metadata so it survives tab closes
        this.persistFileMeta();

        const totalNotes = this.countNotes(this.notes);
        noteCount.textContent = `${totalNotes} note${totalNotes !== 1 ? 's' : ''}`;
        
        // Count words across all notes
        const totalWords = this.countWords(this.notes);
        if (wordCount) {
            wordCount.textContent = `${totalWords} word${totalWords !== 1 ? 's' : ''}`;
        }
    }

    // Persist currentFile and customFileName to localStorage
    persistFileMeta() {
        try {
            if (this.customFileName && this.customFileName.trim() !== '') {
                localStorage.setItem('super-list-custom-file-name', this.customFileName);
            } else {
                localStorage.removeItem('super-list-custom-file-name');
            }
            if (this.currentFile && this.currentFile.trim() !== '') {
                localStorage.setItem('super-list-current-file-name', this.currentFile);
            } else {
                localStorage.removeItem('super-list-current-file-name');
            }
        } catch (e) {
            console.warn('Could not persist file metadata', e);
        }
    }

    // Restore file name metadata on startup
    restoreFileMeta() {
        try {
            const storedCustom = localStorage.getItem('super-list-custom-file-name');
            const storedCurrent = localStorage.getItem('super-list-current-file-name');
            if (storedCustom) this.customFileName = storedCustom;
            if (storedCurrent) this.currentFile = storedCurrent;
        } catch (e) {
            console.warn('Could not restore file metadata', e);
        }
    }

    countWords(notes) {
        let wordCount = 0;
        notes.forEach(note => {
            if (note.text) {
                // Simple word counting - split by whitespace and filter empty
                const words = note.text.trim().split(/\s+/).filter(word => word.length > 0);
                wordCount += words.length;
            }
            wordCount += this.countWords(note.children);
        });
        return wordCount;
    }

    countNotes(notes) {
        let count = notes.length;
        notes.forEach(note => {
            count += this.countNotes(note.children);
        });
        return count;
    }

    render() {
        const container = document.getElementById('notesList');
        if (!container) {
            console.error('notesList container not found!');
            return;
        }

        // Start performance monitoring if available
        const timer = this.performanceMonitor ? this.performanceMonitor.startTiming('renderTime') : null;

        const notesToRender = this.notes;
        console.log('Rendering', notesToRender.length, 'notes');

        if (notesToRender.length === 0) {
            if (this.isSearchActive) {
                container.innerHTML = `
                    <div class="empty-state">
                        <h3>No search results</h3>
                        <p>No notes match your search criteria</p>
                        <p><small>Try different keywords or clear the search</small></p>
                    </div>
                `;
            } else {
                container.innerHTML = `
                    <div class="empty-state">
                        <h3>No notes yet</h3>
                        <p>Click "Add Chapter" to create your first note</p>
                        <p><small>Ctrl+N: New File | Ctrl+O: Open | Ctrl+S: Save</small></p>
                    </div>
                `;
            }
            return;
        }

        container.innerHTML = this.renderNotes(notesToRender);
        this.updateStatus();
        
        // End performance monitoring if available
        if (timer && this.performanceMonitor) {
            const renderTime = this.performanceMonitor.endTiming(timer);
            if (renderTime > 100) { // Log slow renders
                console.log(`Slow render detected: ${renderTime.toFixed(2)}ms for ${notesToRender.length} notes`);
            }
        }
        
        // Update keyboard navigation
        if (this.keyboardNavigation) {
            this.keyboardNavigation.updateFocusableElements();
        }
    }

    renderNotes(notes, level = 0) {
        return notes.map((note, index) => this.renderNote(note, level, index)).join('');
    }

    renderNote(note, level = 0, index = 0) {
        const hasChildren = note.children.length > 0;
        const toggleIcon = hasChildren ? (note.collapsed ? '▶️' : '🔽') : '📄';
        const highlightClass = note.highlighted ? 'highlighted' : '';
        const codeBlockClass = note.isCodeBlock ? 'code-block' : '';
        
        // Build style string from note.style object
        const noteStyle = note.style ? Object.entries(note.style)
            .map(([key, value]) => `${key.replace(/([A-Z])/g, '-$1').toLowerCase()}: ${value}`)
            .join('; ') : '';

        // Escape the note text for HTML attributes
        const escapedText = this.escapeHtml(note.text);

        // Render different input types based on isCodeBlock (custom collapsed/expanded views)
        let inputElement;
        if (note.isCodeBlock) {
            const rawLines = (note.text || '').split(/\n/);
            const title = note.codeTitle || 'Code Block';
            const previewLine = rawLines[0] || '';
            const escapedTitle = this.escapeHtml(title);
            const escapedPreview = this.escapeHtml(previewLine);
            if (note.isCodeExpanded) {
                const rows = Math.min(Math.max(rawLines.length, 4), 40);
                inputElement = `
                <div class="code-block-container expanded" style="${noteStyle}" onclick="app.toggleCodeBlockSize(${note.id}, event)">
                    <div class="code-block-title" ondblclick="app.editCodeBlockTitle(${note.id}); event.stopPropagation();" title="Double-click to rename">${escapedTitle} <span class="code-block-hint">(single click toggles • double click renames)</span></div>
                    <textarea class="code-block-textarea" rows="${rows}" 
                        onblur="app.updateNoteText(${note.id}, this.value)"
                        onkeydown="app.handleCodeBlockKeyDown(event, ${note.id})"
                        placeholder="// Enter your code here...">${escapedText}</textarea>
                </div>`;
            } else {
                inputElement = `
                <div class="code-block-container collapsed" style="${noteStyle}" onclick="app.toggleCodeBlockSize(${note.id}, event)">
                    <div class="code-block-title" ondblclick="app.editCodeBlockTitle(${note.id}); event.stopPropagation();" title="Double-click to rename">${escapedTitle}</div>
                    <pre class="code-block-preview">${escapedPreview}</pre>
                </div>`;
            }
        } else {
            // Multiline textarea with auto-grow
            const lineCount = (note.text || '').split(/\n/).length;
            const rows = Math.min(Math.max(lineCount, 1), 20);
            inputElement = `<textarea class="note-content note-textarea" rows="${rows}" 
                   style="${noteStyle}"
                   onblur="app.updateNoteText(${note.id}, this.value)"
                   onkeydown="app.handleKeyDown(event, ${note.id})"
                   placeholder="Enter note...">${escapedText}</textarea>`;
        }

        // Change the toggle button icon for code blocks
        const codeToggleTitle = note.isCodeBlock ? 'Convert to regular text' : 'Convert to code block';
        const codeToggleIcon = note.isCodeBlock ? '📝' : '💻';

                // Build left indicator: arrow button if has children; otherwise image badge for sub-notes (level>0)
            const leftIndicator = hasChildren
                ? `<button class="toggle-btn" onclick="app.toggleCollapse(${note.id})">${toggleIcon}</button>`
                : (level > 0
                ? `<span class="image-badge" aria-hidden="true" title="Drag to reorder" draggable="true"
                     ondragstart="app.handleDragStart(event, ${note.id})">🔹</span>`
                : `<span class="left-spacer"></span>`);

        return `
            <div class="note-item ${note.collapsed ? 'collapsed' : ''} ${highlightClass} ${codeBlockClass}" data-id="${note.id}"
                 ondragover="app.handleDragOver(event, ${note.id})" ondrop="app.handleDrop(event, ${note.id})">
                <div class="note-header" style="${noteStyle}">
                    ${leftIndicator}
                    ${inputElement}
                    <div class="note-actions">
                        <button class="action-btn" onclick="app.addNote(${note.id})" title="Add child">➕</button>
                        <button class="action-btn" onclick="app.moveNote(${note.id})" title="Move note">📦</button>
                        <button class="action-btn" onclick="app.sortChildren(${note.id})" title="Sort children A-Z">🔤</button>
                        <button class="action-btn" onclick="app.toggleCodeBlock(${note.id})" title="${codeToggleTitle}">${codeToggleIcon}</button>
                        <button class="action-btn" onclick="app.styleNote(${note.id})" title="Style note">🎨</button>
                        <button class="action-btn" onclick="app.deleteNote(${note.id})" title="Delete">🗑️</button>
                        <button class="action-btn" onclick="app.openNote(${note.id})" title="Open/Focus note">👁️</button>
                    </div>
                </div>
                ${hasChildren && !note.collapsed ? `
                    <div class="note-children">
                        ${this.renderNotes(note.children, level + 1)}
                    </div>
                ` : ''}
            </div>
        `;
    }

    handleDragStart(event, noteId) {
        const note = this.findNoteById(noteId);
        if (!note) return;
        this.dragSourceId = noteId;
        this.dragParentId = note.parentId || null;
        event.dataTransfer.effectAllowed = 'move';
        // Provide minimal data to satisfy some browsers
        event.dataTransfer.setData('text/plain', String(noteId));
    }

    handleDragOver(event, targetNoteId) {
        if (this.dragSourceId === null) return;
        // Prevent default to allow drop
        event.preventDefault();
        const target = this.findNoteById(targetNoteId);
        if (!target) return;
        // Only allow reordering among siblings (same parent)
        const sameParent = (target.parentId || null) === this.dragParentId;
        const el = document.querySelector(`[data-id='${targetNoteId}']`);
        if (el) {
            if (sameParent) {
                el.classList.add('drag-over');
            } else {
                el.classList.remove('drag-over');
            }
        }
    }

    handleDrop(event, targetNoteId) {
        if (this.dragSourceId === null) return;
        event.preventDefault();
        const sourceId = this.dragSourceId;
        const sourceNote = this.findNoteById(sourceId);
        const targetNote = this.findNoteById(targetNoteId);
        if (!sourceNote || !targetNote || sourceId === targetNoteId) {
            this.clearDragVisuals();
            this.dragSourceId = null;
            return;
        }
        // Only reorder within same parent
        if ((sourceNote.parentId || null) !== (targetNote.parentId || null)) {
            this.clearDragVisuals();
            this.dragSourceId = null;
            return;
        }
        const parentId = sourceNote.parentId || null;
        const siblings = parentId === null ? this.notes : this.findNoteById(parentId).children;
        // Remove source
        const srcIndex = siblings.findIndex(n => n.id === sourceId);
        const [removed] = siblings.splice(srcIndex, 1);
        // Find target index after removal adjustment
        let tgtIndex = siblings.findIndex(n => n.id === targetNoteId);
        // Decide before/after based on cursor position
        const targetEl = document.querySelector(`[data-id='${targetNoteId}']`);
        if (targetEl) {
            const rect = targetEl.getBoundingClientRect();
            const midpoint = rect.top + rect.height / 2;
            const after = event.clientY > midpoint;
            tgtIndex = after ? tgtIndex + 1 : tgtIndex;
        }
        // Insert at new position
        siblings.splice(tgtIndex, 0, removed);
        this.dragSourceId = null;
        this.dragParentId = null;
        this.clearDragVisuals();
        this.markUnsaved();
        this.render();
    }

    clearDragVisuals() {
        document.querySelectorAll('.drag-over').forEach(el => el.classList.remove('drag-over'));
    }

    

    handleKeyDown(event, noteId) {
        if (event.key === 'Enter') {
            if (event.shiftKey) {
                // Allow newline insertion in textarea
                return; // default behavior keeps newline
            }
            event.preventDefault();
            this.updateNoteText(noteId, event.target.value);
            this.addNote(noteId, '');
        }
    }

    focusNote(id) {
        setTimeout(() => {
            const input = document.querySelector(`[data-id="${id}"] .note-content`);
            if (!input) return;

            // Always move keyboard focus, but only update visual focus
            // highlight via the shared helper (respects autoFocusMode).
            this.applyFocusHighlight(id);

            input.focus();
        }, 100);
    }

    openNote(id) {
        // Toggle focus mode for a specific note when using the per-note button.
        const isAlreadyFocused = document.querySelector(`[data-id="${id}"]`)?.classList.contains('focus-highlight');

        if (isAlreadyFocused) {
            // Turn OFF focus mode when clicking again on the same note
            document.querySelectorAll('.note-item.focus-highlight').forEach(el => {
                el.classList.remove('focus-highlight');
            });
            this.lastFocusedNoteId = null;
            return;
        }

        // If we're in search mode, automatically clear search to show context
        if (this.isSearchActive) {
            this.clearSearch();
        }
        
        // Ensure the note and its parents are expanded
        this.expandNoteAndParents(id);
        
        // Remember this note as last focused
        this.lastFocusedNoteId = id;

        // Focus the note and apply highlight
        this.focusNote(id);
        
        // Scroll to the note
        this.scrollToNote(id);
    }

    // Apply yellow focus highlight to a note and its direct parent.
    // This helper centralizes the logic and can be gated by autoFocusMode.
    applyFocusHighlight(id) {
        // Remove previous focus highlight from all notes
        document.querySelectorAll('.note-item.focus-highlight').forEach(el => {
            el.classList.remove('focus-highlight');
        });

        // Add highlight to the current note and ONLY its direct parent
        const noteObj = this.findNoteById(id);
        const highlightIds = [];

        if (noteObj) {
            // Always highlight the focused note itself
            highlightIds.push(noteObj.id);

            // Also highlight ONLY the first parent ("mother" note)
            if (noteObj.parentId != null) {
                const parent = this.findNoteById(noteObj.parentId);
                if (parent) {
                    highlightIds.push(parent.id);
                }
            }
        }

        highlightIds.forEach(noteId => {
            const container = document.querySelector(`[data-id="${noteId}"]`);
            if (container) container.classList.add('focus-highlight');
        });
    }

    expandNoteAndParents(noteId) {
        const note = this.findNoteById(noteId);
        if (!note) return;

        // Find and expand all parent notes
        this.expandParentsRecursive(this.notes, noteId);
        this.render();
    }

    expandParentsRecursive(notes, targetId) {
        for (let note of notes) {
            if (note.id === targetId) {
                // When we reach the target, ensure it itself is not collapsed
                note.collapsed = false;
                return true; // Found the target
            }
            
            // Check if target is in children
            if (this.expandParentsRecursive(note.children, targetId)) {
                note.collapsed = false; // Expand this parent so its children (sub notes) are visible
                return true;
            }
        }
        return false;
    }

    scrollToNote(id) {
        setTimeout(() => {
            const noteElement = document.querySelector(`[data-id="${id}"]`);
            if (noteElement) {
                noteElement.scrollIntoView({ 
                    behavior: 'smooth', 
                    block: 'center' 
                });

                // If this note is a code block, ensure it is expanded
                const note = this.findNoteById(id);
                if (note && note.isCodeBlock && !note.isCodeExpanded) {
                    this.expandCodeBlock(id);
                }
            }
        }, 200);
    }

    showNotification(message, type = 'success', duration = null) {
        const notification = document.createElement('div');
        notification.className = `notification ${type}`;
        
        // Handle multi-line messages
        if (message.includes('\n')) {
            notification.innerHTML = message.split('\n').map(line => `<div>${line}</div>`).join('');
        } else {
            notification.textContent = message;
        }
        
        document.body.appendChild(notification);

        // Determine duration based on notification type or override
        const notificationDuration = duration || (type === 'info' ? 4000 : 2500);

        setTimeout(() => notification.classList.add('show'), 100);
        setTimeout(() => {
            notification.classList.remove('show');
            setTimeout(() => {
                if (document.body.contains(notification)) {
                    document.body.removeChild(notification);
                }
            }, 300);
        }, notificationDuration);
    }

    showDataDirectoryReminder(filename) {
        const message = `💡 Move ${filename} from Downloads to: super-list-desktop\\data\\`;
        this.showNotification(message, 'info');
    }

    showWelcomeTip() {
        // Only show on first run if no notes exist
        if (this.notes.length === 0 && !localStorage.getItem('super-list-welcome-shown')) {
            const message = '📝 Welcome! Files save to Downloads - organize them in super-list-desktop\\data\\ folder';
            this.showNotification(message, 'info');
            localStorage.setItem('super-list-welcome-shown', 'true');
        }
    }

    expandAll() {
        this.setAllNotesCollapsedState(this.notes, false);
        
        // If we're in search mode, also update search results
        if (this.isSearchActive && this.searchResults) {
            this.setAllNotesCollapsedState(this.searchResults, false);
        }
        
        this.markUnsaved();
        this.render();
        this.showNotification('All notes expanded');

        // Update toggle button label/state if present
        this.updateExpandToggleButton(true);
    }

    collapseAll() {
        this.setAllNotesCollapsedState(this.notes, true);
        
        // If we're in search mode, also update search results
        if (this.isSearchActive && this.searchResults) {
            this.setAllNotesCollapsedState(this.searchResults, true);
        }
        
        this.markUnsaved();
        this.render();
        this.showNotification('All notes collapsed');

        // Update toggle button label/state if present
        this.updateExpandToggleButton(false);
    }

    toggleExpandAll() {
        // Determine if most notes are currently collapsed or expanded
        const anyExpanded = this.notes.some(n => !n.collapsed || (n.children && n.children.some(c => !c.collapsed)));
        if (anyExpanded) {
            this.collapseAll();
        } else {
            this.expandAll();
        }
    }

    updateExpandToggleButton(isExpanded) {
        const btn = document.getElementById('expandToggleBtn');
        if (!btn) return;
        if (isExpanded) {
            btn.textContent = '📁 Collapse All';
        } else {
            btn.textContent = '📂 Expand All';
        }
    }

    setAllNotesCollapsedState(notes, collapsed) {
        notes.forEach(note => {
            note.collapsed = collapsed;
            if (note.children && note.children.length > 0) {
                this.setAllNotesCollapsedState(note.children, collapsed);
            }
        });
    }

    showSuggestions(searchTerm) {
        if (searchTerm.length < 2) {
            this.hideSuggestions();
            return;
        }

        const suggestions = this.getSuggestions(searchTerm.toLowerCase());
        const suggestionsContainer = document.getElementById('searchSuggestions');
        
        if (suggestions.length === 0) {
            this.hideSuggestions();
            return;
        }

        suggestionsContainer.innerHTML = suggestions
            .slice(0, 5) // Show max 5 suggestions
            .map((suggestion, index) => `
                <div class="suggestion-item" data-index="${index}" onclick="app.selectSuggestionById(${suggestion.id})">
                    <span class="suggestion-text">${this.highlightMatch(suggestion.text, searchTerm)}</span>
                    <span class="suggestion-path">${suggestion.path}</span>
                </div>
            `).join('');
        
        suggestionsContainer.style.display = 'block';
        this.selectedSuggestionIndex = -1;
    }

    hideSuggestions() {
        document.getElementById('searchSuggestions').style.display = 'none';
        this.selectedSuggestionIndex = -1;
    }

    getSuggestions(searchTerm) {
        const suggestions = [];
        this.collectSuggestions(this.notes, searchTerm, [], suggestions);
        
        // Sort by relevance (exact matches first, then starts with, then contains)
        return suggestions.sort((a, b) => {
            const aLower = a.text.toLowerCase();
            const bLower = b.text.toLowerCase();
            
            if (aLower === searchTerm) return -1;
            if (bLower === searchTerm) return 1;
            if (aLower.startsWith(searchTerm)) return -1;
            if (bLower.startsWith(searchTerm)) return 1;
            return 0;
        });
    }

    collectSuggestions(notes, searchTerm, path, suggestions) {
        notes.forEach(note => {
            if (note.text.toLowerCase().includes(searchTerm)) {
                const currentPath = path.length > 0 ? path.join(' > ') : 'Root';
                suggestions.push({
                    text: note.text,
                    path: currentPath,
                    id: note.id
                });
            }
            
            if (note.children && note.children.length > 0) {
                this.collectSuggestions(note.children, searchTerm, [...path, note.text.substring(0, 20)], suggestions);
            }
        });
    }

    highlightMatch(text, searchTerm) {
        const regex = new RegExp(`(${searchTerm.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'gi');
        return text.replace(regex, '<mark>$1</mark>');
    }

    navigateSuggestions(direction) {
        const suggestions = document.querySelectorAll('.suggestion-item');
        if (suggestions.length === 0) return;

        // Remove previous selection
        if (this.selectedSuggestionIndex >= 0) {
            suggestions[this.selectedSuggestionIndex].classList.remove('selected');
        }

        // Update index
        if (direction === 'down') {
            this.selectedSuggestionIndex = (this.selectedSuggestionIndex + 1) % suggestions.length;
        } else {
            this.selectedSuggestionIndex = this.selectedSuggestionIndex <= 0 ? suggestions.length - 1 : this.selectedSuggestionIndex - 1;
        }

        // Add new selection
        suggestions[this.selectedSuggestionIndex].classList.add('selected');
        
        // Update search input with selected suggestion
        const selectedIdAttr = suggestions[this.selectedSuggestionIndex].getAttribute('onclick') || '';
        const match = selectedIdAttr.match(/selectSuggestionById\((\d+)\)/);
        if (match) {
            const id = parseInt(match[1], 10);
            this.selectSuggestionById(id);
        }
    }

    selectSuggestion(suggestionText) {
        document.getElementById('searchInput').value = suggestionText;
        this.hideSuggestions();
        this.performSearch();
    }

    // New helper: select a suggestion by its note ID and navigate
    selectSuggestionById(noteId) {
        this.hideSuggestions();

        // Ensure the note and its parents are expanded in the main tree
        this.expandNoteAndParents(noteId);

        // Re-render so expanded state is visible
        this.render();
        // Scroll to the note and apply focus highlight + yellow border
        this.scrollToNote(noteId);
        this.applyFocusHighlight(noteId);
        const el = document.querySelector(`[data-id="${noteId}"]`);
        if (el) el.classList.add('search-hit');
    }

    showShortcuts() {
        const overlay = document.createElement('div');
        overlay.className = 'modal-overlay';
        const shortcutsHtml = [];
        shortcutsHtml.push('<div class="modal-dialog shortcuts-dialog">');
        shortcutsHtml.push('<div class="modal-header"><h3>⌨️ Keyboard Shortcuts</h3><button class="modal-close" onclick="app.closeShortcutsDialog()">&times;</button></div>');
        shortcutsHtml.push('<div class="modal-body"><div class="shortcuts-grid">');
        // File Operations
        shortcutsHtml.push('<div class="shortcuts-section"><h4>📁 File Operations</h4>' +
            '<div class="shortcut-item"><kbd>Ctrl</kbd> + <kbd>N</kbd><span>New File</span></div>' +
            '<div class="shortcut-item"><kbd>Ctrl</kbd> + <kbd>O</kbd><span>Open File</span></div>' +
            '<div class="shortcut-item"><kbd>Ctrl</kbd> + <kbd>S</kbd><span>Save File</span></div>' +
            '<div class="shortcut-item"><kbd>Ctrl</kbd> + <kbd>Shift</kbd> + <kbd>S</kbd><span>Save As</span></div>' +
        '</div>');
        // Note Editing
        shortcutsHtml.push('<div class="shortcuts-section"><h4>📝 Note Editing</h4>' +
            '<div class="shortcut-item"><kbd>Enter</kbd><span>Add Child Note</span></div>' +
            '<div class="shortcut-item"><kbd>Shift</kbd> + <kbd>Enter</kbd><span>New Line (inside note)</span></div>' +
            '<div class="shortcut-item"><kbd>Tab</kbd><span>Indent Note</span></div>' +
            '<div class="shortcut-item"><kbd>Shift</kbd> + <kbd>Tab</kbd><span>Outdent Note</span></div>' +
            '<div class="shortcut-item"><kbd>Ctrl</kbd> + <kbd>Q</kbd><span>Convert to Code Block</span></div>' +
            '<div class="shortcut-item"><kbd>Click</kbd> <span class="shortcut-desc">file name</span><span>Rename Document</span></div>' +
        '</div>');
        // Search & Navigation
        shortcutsHtml.push('<div class="shortcuts-section"><h4>🔍 Search & Navigation</h4>' +
            '<div class="shortcut-item"><kbd>Ctrl</kbd> + <kbd>F</kbd><span>Toggle Note Focus / Focus Search</span></div>' +
            '<div class="shortcut-item"><kbd>Enter</kbd> <span class="shortcut-desc">in search</span><span>Search Notes</span></div>' +
            '<div class="shortcut-item"><kbd>Escape</kbd> <span class="shortcut-desc">in search</span><span>Clear Search</span></div>' +
            '<div class="shortcut-item"><kbd>↑</kbd> <kbd>↓</kbd> <span class="shortcut-desc">in search</span><span>Navigate Suggestions</span></div>' +
        '</div>');
        // View Controls
        shortcutsHtml.push('<div class="shortcuts-section"><h4>🎛️ View Controls</h4>' +
            '<div class="shortcut-item"><kbd>F11</kbd><span>Toggle Fullscreen</span></div>' +
            '<div class="shortcut-item"><span class="shortcut-btn">📂 Expand All</span><span>Expand All Notes</span></div>' +
            '<div class="shortcut-item"><span class="shortcut-btn">📁 Collapse All</span><span>Collapse All Notes</span></div>' +
            '<div class="shortcut-item"><span class="shortcut-btn">🌙 Dark Mode</span><span>Toggle Dark/Light Mode</span></div>' +
        '</div>');
        // Note Actions
        shortcutsHtml.push('<div class="shortcuts-section"><h4>🎨 Note Actions</h4>' +
            '<div class="shortcut-item"><span class="shortcut-btn">➕</span><span>Add Child Note</span></div>' +
            '<div class="shortcut-item"><span class="shortcut-btn">📦</span><span>Move Note</span></div>' +
            '<div class="shortcut-item"><span class="shortcut-btn">🔤</span><span>Sort Children A-Z</span></div>' +
            '<div class="shortcut-item"><span class="shortcut-btn">🎨</span><span>Style Note</span></div>' +
            '<div class="shortcut-item"><span class="shortcut-btn">👁️</span><span>Open/Focus Note</span></div>' +
            '<div class="shortcut-item"><span class="shortcut-btn">🗑️</span><span>Delete Note</span></div>' +
        '</div>');
        // Export & Tools
        shortcutsHtml.push('<div class="shortcuts-section"><h4>📊 Export & Tools</h4>' +
            '<div class="shortcut-item"><span class="shortcut-btn">🕸️ Export Graph</span><span>Export to Graph Format</span></div>' +
            '<div class="shortcut-item"><span class="shortcut-btn">⌨️ Shortcuts</span><span>Show This Dialog</span></div>' +
        '</div>');
        shortcutsHtml.push('</div>'); // end shortcuts-grid
        // Footer
        shortcutsHtml.push('<div class="shortcuts-footer"><p><strong>💡 Tips:</strong></p><ul>' +
            '<li>Files are saved with custom name + date timestamp</li>' +
            '<li>Move saved files to <code>super-list-desktop\\data\\</code> folder</li>' +
            '<li>Search supports partial matches and suggestions</li>' +
            '<li>Per-note styling includes fonts, colors, and formatting</li>' +
        '</ul></div></div>');
        shortcutsHtml.push('<div class="modal-footer"><button class="btn primary" onclick="app.closeShortcutsDialog()">Got it!</button></div>');
        shortcutsHtml.push('</div>'); // end modal-dialog
        overlay.innerHTML = shortcutsHtml.join('');
        
        document.body.appendChild(overlay);
        setTimeout(() => overlay.classList.add('show'), 10);
    }

    initDarkMode() {
        // Load dark mode preference from localStorage
        const savedDarkMode = localStorage.getItem('super-list-dark-mode');
        if (savedDarkMode === 'true') {
            this.isDarkMode = true;
            document.body.classList.add('dark-mode');
            this.updateDarkModeButton();
        }
    }

    toggleDarkMode() {
        this.isDarkMode = !this.isDarkMode;
        
        if (this.isDarkMode) {
            document.body.classList.add('dark-mode');
            this.showNotification('🌙 Dark mode enabled', 'success');
        } else {
            document.body.classList.remove('dark-mode');
            this.showNotification('☀️ Light mode enabled', 'success');
        }
        
        // Save preference
        localStorage.setItem('super-list-dark-mode', this.isDarkMode.toString());
        
        // Update button appearance
        this.updateDarkModeButton();
    }

    updateDarkModeButton() {
        const darkModeBtn = document.getElementById('darkModeBtn');
        if (this.isDarkMode) {
            darkModeBtn.innerHTML = '☀️ Light Mode';
            darkModeBtn.classList.add('active');
        } else {
            darkModeBtn.innerHTML = '🌙 Dark Mode';
            darkModeBtn.classList.remove('active');
        }
    }

    // Auto Focus Mode: when enabled, focusing a note automatically moves the
    // yellow highlight to that note and its direct parent.
    initAutoFocusMode() {
        try {
            const stored = localStorage.getItem('super-list-auto-focus-mode');
            this.autoFocusMode = stored === 'true';
        } catch (e) {
            this.autoFocusMode = false;
        }
        this.updateAutoFocusButton();
    }

    toggleAutoFocusMode() {
        this.autoFocusMode = !this.autoFocusMode;
        try {
            localStorage.setItem('super-list-auto-focus-mode', this.autoFocusMode.toString());
        } catch (e) {
            console.warn('Could not persist auto focus mode', e);
        }
        this.updateAutoFocusButton();
        this.showNotification(
            this.autoFocusMode ? 'Auto Focus Mode enabled' : 'Auto Focus Mode disabled',
            'info'
        );
    }

    updateAutoFocusButton() {
        const btn = document.getElementById('autoFocusModeBtn');
        if (!btn) return;
        if (this.autoFocusMode) {
            btn.innerHTML = '🎯 Auto Focus: ON';
            btn.classList.add('active');
        } else {
            btn.innerHTML = '🎯 Auto Focus: OFF';
            btn.classList.remove('active');
        }
    }

    closeShortcutsDialog() {
        const overlay = document.querySelector('.modal-overlay');
        if (overlay) {
            overlay.classList.remove('show');
            setTimeout(() => document.body.removeChild(overlay), 300);
        }
    }

    // Add method to manually save to localStorage
    saveToLocalStorage() {
        try {
            localStorage.setItem('super-list-desktop-notes', JSON.stringify(this.notes));
            document.getElementById('lastSaved').textContent = 'Manually saved: ' + new Date().toLocaleTimeString();
            this.showNotification('Notes saved to browser storage', 'success');
            console.log('Manual save to localStorage successful');
        } catch (error) {
            console.error('Manual save to localStorage failed:', error);
            this.showNotification('Failed to save to browser storage', 'error');
        }
    }

    // Helper function to escape HTML attributes
    escapeHtml(text) {
        if (!text) return '';
        return text
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }
}

// Window control functions (for desktop app feel)
function minimizeWindow() {
    // In a real desktop app, this would minimize the window
    console.log('Minimize window');
}

function toggleMaximize() {
    // In a real desktop app, this would toggle maximize
    if (document.fullscreenElement) {
        document.exitFullscreen();
    } else {
        document.documentElement.requestFullscreen();
    }
}

function closeWindow() {
    // Always confirm before closing
    const message = app.hasUnsavedChanges 
        ? 'You have unsaved changes. Are you sure you want to close Super List Desktop?' 
        : 'Are you sure you want to close Super List Desktop?';
    
    if (confirm(message)) {
        window.close();
    }
}

// Initialize the app
const app = new SuperListDesktop();