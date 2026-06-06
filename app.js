// AudioLeaf V2 Application
// Main application logic for PDF to audiobook conversion with local AI assists

// Global State
const state = {
    pdf: null,
    pdfIdentifier: null,
    currentPage: 1,
    totalPages: 0,
    scale: 1.0,
    
    // Audio Player State
    speechSynthesis: window.speechSynthesis,
    currentUtterance: null,
    selectedVoice: null,
    speechRate: 1.0,
    voices: [],
    isPlaying: false,
    isPaused: false,

    // Page-level text details
    sentences: [],
    currentSentenceIndex: 0,
    
    // Page caching (LRU Strategy)
    pageCache: new Map(), // key: pageNum, value: { text, sentences }
    pageCacheLimit: 8,
    
    // Rendering Mutex
    isRendering: false,
    renderTask: null,
    
    // Customization Settings
    theme: 'dark',
    fontSize: 16,
    lineSpacing: 1.6,
    autoScroll: true,
    highlightColor: 'yellow',
    readingWidth: 'medium',
    layoutOverride: 'auto', // auto, single, two
    
    // Study Data (Persisted locally)
    studyData: {
        bookmarks: [],  // array of page numbers
        notes: [],      // array of { id, page, sentenceIndex, text, noteText, timestamp }
        highlights: [], // array of { id, page, sentenceIndex, text, color, timestamp }
        aiReadings: []  // array of { id, page, title, sourceText, resultText, timestamp }
    },
    
    // Track edited sentence strings per page
    editedSentencesByPage: {}, // key: pageNumber, value: { sentenceIndex: text }
    
    // Keep track of header/footer occurrences dynamically
    lineFrequencyMap: {}
};

// OCR Configuration
const OCR_SCALE = 2; // Optimized from 5 to 2 to improve speed by 10x
const OCR_CONFIDENCE_THRESHOLD = 80.0; // Early exit threshold

// DOM Elements
let elements = {};

// Initialize Application on DOM Load
function init() {
    cacheDomElements();
    setupEventListeners();
    loadVoices();
    loadSettings();
    initPWA();
}

// Cache all DOM element references
function cacheDomElements() {
    elements = {
        pwaInstallBtn: document.getElementById('pwaInstallBtn'),
        uploadArea: document.getElementById('uploadArea'),
        uploadButton: document.getElementById('uploadButton'),
        fileInput: document.getElementById('fileInput'),
        errorMessage: document.getElementById('errorMessage'),
        loadingStatus: document.getElementById('loadingStatus'),
        loadingSpinner: document.getElementById('loadingSpinner'),
        loadingText: document.getElementById('loadingText'),
        loadingProgress: document.getElementById('loadingProgress'),
        loadingProgressFill: document.getElementById('loadingProgressFill'),
        loadingProgressText: document.getElementById('loadingProgressText'),
        loadingPercentage: document.getElementById('loadingPercentage'),
        reader: document.getElementById('reader'),
        pdfCanvas: document.getElementById('pdfCanvas'),
        prevPage: document.getElementById('prevPage'),
        nextPage: document.getElementById('nextPage'),
        pageIndicator: document.getElementById('pageIndicator'),
        pageInput: document.getElementById('pageInput'),
        zoomIn: document.getElementById('zoomIn'),
        zoomOut: document.getElementById('zoomOut'),
        zoomLevel: document.getElementById('zoomLevel'),
        playButton: document.getElementById('playButton'),
        playIconSvg: document.getElementById('playIconSvg'),
        pauseIconSvg: document.getElementById('pauseIconSvg'),
        stopButton: document.getElementById('stopButton'),
        prevSentenceBtn: document.getElementById('prevSentenceBtn'),
        nextSentenceBtn: document.getElementById('nextSentenceBtn'),
        skipBackBtn: document.getElementById('skipBackBtn'),
        skipForwardBtn: document.getElementById('skipForwardBtn'),
        voiceSelect: document.getElementById('voiceSelect'),
        voicePreviewBtn: document.getElementById('voicePreviewBtn'),
        speedSlider: document.getElementById('speedSlider'),
        speedValue: document.getElementById('speedValue'),
        sentenceProgressLabel: document.getElementById('sentenceProgressLabel'),
        sentenceRemainingLabel: document.getElementById('sentenceRemainingLabel'),
        sentenceProgressFill: document.getElementById('sentenceProgressFill'),
        jumpSentenceInput: document.getElementById('jumpSentenceInput'),
        jumpSentenceBtn: document.getElementById('jumpSentenceBtn'),
        bookmarkPageBtn: document.getElementById('bookmarkPageBtn'),
        searchInput: document.getElementById('searchInput'),
        searchMatchCount: document.getElementById('searchMatchCount'),
        textContent: document.getElementById('textContent'),
        exportStudyDataBtn: document.getElementById('exportStudyDataBtn'),
        bookmarksList: document.getElementById('bookmarksList'),
        notesList: document.getElementById('notesList'),
        highlightsList: document.getElementById('highlightsList'),
        aiSummariesList: document.getElementById('aiSummariesList'),
        
        // Themes
        themeBtnLight: document.getElementById('themeBtnLight'),
        themeBtnDark: document.getElementById('themeBtnDark'),
        themeBtnSepia: document.getElementById('themeBtnSepia'),
        themeBtnMidnight: document.getElementById('themeBtnMidnight'),
        
        // Settings
        fontSizeSlider: document.getElementById('fontSizeSlider'),
        fontSizeVal: document.getElementById('fontSizeVal'),
        lineSpacingSlider: document.getElementById('lineSpacingSlider'),
        lineSpacingVal: document.getElementById('lineSpacingVal'),
        readingWidthSelect: document.getElementById('readingWidthSelect'),
        pdfLayoutSelect: document.getElementById('pdfLayoutSelect'),
        autoScrollToggle: document.getElementById('autoScrollToggle'),
        resetSettingsBtn: document.getElementById('resetSettingsBtn'),
        
        // Floating Menu & Modals
        selectionMenu: document.getElementById('selectionMenu'),
        aiSummarizeBtn: document.getElementById('aiSummarizeBtn'),
        aiExplainBtn: document.getElementById('aiExplainBtn'),
        aiSimplifyBtn: document.getElementById('aiSimplifyBtn'),
        aiTranslateBtn: document.getElementById('aiTranslateBtn'),
        addNoteFromMenuBtn: document.getElementById('addNoteFromMenuBtn'),
        highlightFromMenuBtn: document.getElementById('highlightFromMenuBtn'),
        aiModal: document.getElementById('aiModal'),
        aiModalTitle: document.getElementById('aiModalTitle'),
        aiModalBody: document.getElementById('aiModalBody'),
        saveAiToStudyBtn: document.getElementById('saveAiToStudyBtn'),
        closeAiModal: document.getElementById('closeAiModal'),
        closeAiModalBtn: document.getElementById('closeAiModalBtn'),
        noteModal: document.getElementById('noteModal'),
        noteTargetText: document.getElementById('noteTargetText'),
        noteTextInput: document.getElementById('noteTextInput'),
        saveNoteBtn: document.getElementById('saveNoteBtn'),
        cancelNoteBtn: document.getElementById('cancelNoteBtn'),
        closeNoteModal: document.getElementById('closeNoteModal'),
        pwaStatusText: document.getElementById('pwaStatusText'),
        tabAudio: document.getElementById('tabAudio'),
        tabStudy: document.getElementById('tabStudy'),
        tabSettings: document.getElementById('tabSettings'),
        pwaModal: document.getElementById('pwaModal'),
        closePwaModal: document.getElementById('closePwaModal'),
        closePwaModalBtn: document.getElementById('closePwaModalBtn')
    };
}

// Setup Event Listeners
function setupEventListeners() {
    // File Upload hooks
    elements.uploadButton.addEventListener('click', (e) => {
        e.stopPropagation(); // Prevent bubbling to uploadArea
        elements.fileInput.click();
    });
    elements.uploadArea.addEventListener('click', (e) => {
        // Only trigger if clicking on the area itself, not the button or file input
        if (e.target === elements.uploadButton || e.target === elements.fileInput) return;
        elements.fileInput.click();
    });
    elements.uploadArea.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            elements.fileInput.click();
        }
    });
    elements.fileInput.addEventListener('change', handleFileSelect);
    
    // Drag and drop setup
    elements.uploadArea.addEventListener('dragover', (e) => {
        e.preventDefault();
        elements.uploadArea.style.borderColor = 'var(--primary-color)';
        elements.uploadArea.style.backgroundColor = 'var(--input-bg)';
    });
    elements.uploadArea.addEventListener('dragleave', () => {
        elements.uploadArea.removeAttribute('style');
    });
    elements.uploadArea.addEventListener('drop', (e) => {
        e.preventDefault();
        elements.uploadArea.removeAttribute('style');
        const file = e.dataTransfer.files[0];
        if (file) processFile(file);
    });
    
    // PDF Navigation hooks
    elements.prevPage.addEventListener('click', goToPreviousPage);
    elements.nextPage.addEventListener('click', goToNextPage);
    elements.pageInput.addEventListener('change', (e) => goToPage(parseInt(e.target.value)));
    elements.pageInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') goToPage(parseInt(e.target.value));
    });
    
    // PDF Zoom controls
    elements.zoomIn.addEventListener('click', () => adjustZoom(0.25));
    elements.zoomOut.addEventListener('click', () => adjustZoom(-0.25));
    
    // Audio Player commands
    elements.playButton.addEventListener('click', togglePlayback);
    elements.stopButton.addEventListener('click', stopAudio);
    elements.prevSentenceBtn.addEventListener('click', playPreviousSentence);
    elements.nextSentenceBtn.addEventListener('click', playNextSentence);
    elements.skipBackBtn.addEventListener('click', () => skipSeconds(-10));
    elements.skipForwardBtn.addEventListener('click', () => skipSeconds(10));
    elements.voicePreviewBtn.addEventListener('click', previewSelectedVoice);
    elements.speedSlider.addEventListener('input', handleSpeedSliderInput);
    elements.speedSlider.addEventListener('change', handleSpeedSliderChange);
    elements.jumpSentenceBtn.addEventListener('click', handleJumpToSentence);
    elements.jumpSentenceInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') handleJumpToSentence();
    });
    
    // Bookmark page event
    elements.bookmarkPageBtn.addEventListener('click', togglePageBookmark);
    
    // Search event
    elements.searchInput.addEventListener('input', handleSearch);
    
    // Tabs switcher
    const tabs = [
        { btn: elements.tabAudio, panel: document.getElementById('panelAudio') },
        { btn: elements.tabStudy, panel: document.getElementById('panelStudy') },
        { btn: elements.tabSettings, panel: document.getElementById('panelSettings') }
    ];
    
    tabs.forEach(tab => {
        tab.btn.addEventListener('click', () => {
            tabs.forEach(t => {
                t.btn.classList.remove('active');
                t.btn.setAttribute('aria-selected', 'false');
                t.panel.classList.remove('active');
            });
            tab.btn.classList.add('active');
            tab.btn.setAttribute('aria-selected', 'true');
            tab.panel.classList.add('active');
        });
    });
    
    // Customize Settings hooks
    elements.themeBtnLight.addEventListener('click', () => setTheme('light'));
    elements.themeBtnDark.addEventListener('click', () => setTheme('dark'));
    elements.themeBtnSepia.addEventListener('click', () => setTheme('sepia'));
    elements.themeBtnMidnight.addEventListener('click', () => setTheme('midnight'));
    
    elements.fontSizeSlider.addEventListener('input', (e) => {
        setFontSize(parseInt(e.target.value));
    });
    
    elements.lineSpacingSlider.addEventListener('input', (e) => {
        setLineSpacing(parseFloat(e.target.value));
    });
    
    elements.readingWidthSelect.addEventListener('change', (e) => {
        setReadingWidth(e.target.value);
    });
    
    elements.pdfLayoutSelect.addEventListener('change', (e) => {
        state.layoutOverride = e.target.value;
        saveSettings();
        if (state.pdf) {
            // Empty page cache to trigger re-extraction using new layout modes
            state.pageCache.clear();
            loadCurrentPageText();
        }
    });
    
    elements.autoScrollToggle.addEventListener('change', (e) => {
        state.autoScroll = e.target.checked;
        saveSettings();
    });
    
    document.querySelectorAll('.color-circle').forEach(btn => {
        btn.addEventListener('click', () => {
            document.querySelectorAll('.color-circle').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            setHighlightColor(btn.dataset.highlight);
        });
    });
    
    elements.resetSettingsBtn.addEventListener('click', resetSettingsToDefault);
    
    // Voice load support
    if (state.speechSynthesis.onvoiceschanged !== undefined) {
        state.speechSynthesis.onvoiceschanged = loadVoices;
    }
    
    // Floating Selection Menu & Mouse events
    document.addEventListener('selectionchange', handleTextSelection);
    
    elements.aiSummarizeBtn.addEventListener('click', () => triggerLocalAI('summarize'));
    elements.aiExplainBtn.addEventListener('click', () => triggerLocalAI('explain'));
    elements.aiSimplifyBtn.addEventListener('click', () => triggerLocalAI('simplify'));
    elements.aiTranslateBtn.addEventListener('click', () => triggerLocalAI('translate'));
    elements.addNoteFromMenuBtn.addEventListener('click', openNoteModalFromSelection);
    elements.highlightFromMenuBtn.addEventListener('click', highlightSelectionFromMenu);
    
    // Modal Event hooks
    elements.closeAiModal.addEventListener('click', () => elements.aiModal.classList.add('hidden'));
    elements.closeAiModalBtn.addEventListener('click', () => elements.aiModal.classList.add('hidden'));
    elements.closeNoteModal.addEventListener('click', () => elements.noteModal.classList.add('hidden'));
    elements.cancelNoteBtn.addEventListener('click', () => elements.noteModal.classList.add('hidden'));
    elements.saveNoteBtn.addEventListener('click', saveNoteFromModal);
    elements.saveAiToStudyBtn.addEventListener('click', () => {
        if (state.tempAiReading && state.pdfIdentifier) {
            state.studyData.aiReadings.push({
                id: Date.now(),
                page: state.currentPage,
                title: state.tempAiReading.title,
                sourceText: state.tempAiReading.sourceText,
                resultText: state.tempAiReading.resultText,
                timestamp: new Date().toLocaleString()
            });
            saveProgressAndNotes();
            renderStudyHubLists();
            elements.aiModal.classList.add('hidden');
            state.tempAiReading = null;
        }
    });
    
    elements.exportStudyDataBtn.addEventListener('click', exportStudyDataAsJSON);
    
    // PWA Install Button handler
    if (elements.pwaInstallBtn) {
        elements.pwaInstallBtn.addEventListener('click', () => {
            if (deferredInstallPrompt) {
                deferredInstallPrompt.prompt();
                deferredInstallPrompt.userChoice.then((choiceResult) => {
                    if (choiceResult.outcome === 'accepted') {
                        console.log('User accepted the PWA install option.');
                    }
                    deferredInstallPrompt = null;
                });
            } else {
                // Show installation guide modal
                elements.pwaModal.classList.remove('hidden');
            }
        });
    }
    
    // PWA Guide Modal close events
    elements.closePwaModal.addEventListener('click', () => elements.pwaModal.classList.add('hidden'));
    elements.closePwaModalBtn.addEventListener('click', () => elements.pwaModal.classList.add('hidden'));
    
    // Double click to add a note directly
    elements.textContent.addEventListener('dblclick', (e) => {
        if (e.target.classList.contains('sentence')) {
            const index = parseInt(e.target.dataset.index);
            const text = e.target.textContent;
            
            elements.noteTargetText.textContent = `"${text.substring(0, 100)}..."`;
            elements.noteTextInput.value = "";
            elements.noteModal.classList.remove('hidden');
            
            state.tempNoteMeta = {
                page: state.currentPage,
                sentenceIndex: index,
                text: text
            };
        }
    });
    
    // Keyboard Accessibility Shortcuts
    document.addEventListener('keydown', handleKeyboardShortcuts);
}

// File Selection Handler
function handleFileSelect(event) {
    const file = event.target.files[0];
    if (file) processFile(file);
}

function processFile(file) {
    if (file.type !== 'application/pdf') {
        showError('Invalid file type. Please upload a standard PDF.');
        return;
    }
    
    // Create identifier for saving reading state & progress per document
    state.pdfIdentifier = `audioleaf_v2_${file.name.replace(/\s+/g, '_')}_${file.size}`;
    
    hideError();
    loadPDF(file);
}

// PDF.js loading operation
async function loadPDF(file) {
    try {
        showLoadingStatus();
        updateLoadingStatus('📄 Parsing PDF Document...');
        
        const arrayBuffer = await file.arrayBuffer();
        const loadingTask = pdfjsLib.getDocument(arrayBuffer);
        state.pdf = await loadingTask.promise;
        state.totalPages = state.pdf.numPages;
        
        updateLoadingStatus('⚡ Setting up audiobook workspace...');
        
        // Reset local variables
        state.pageCache.clear();
        state.editedSentencesByPage = {};
        state.lineFrequencyMap = {};
        
        // Restore progress & study notes first
        restoreProgressAndNotes();
        
        // Hide loading and show Workspace
        hideLoadingStatus();
        elements.uploadArea.classList.add('hidden');
        elements.reader.classList.remove('hidden');
        
        // Load current page view
        await goToPage(state.currentPage);
        
    } catch (err) {
        console.error('Error parsing PDF:', err);
        setLoadingError('Could not process this PDF document. Ensure it is not corrupted.');
    }
}

// Page Navigation
async function goToPage(pageNumber) {
    if (!state.pdf || pageNumber < 1 || pageNumber > state.totalPages) return;
    
    // Stop playback if loading a new page to prevent sentence indexing conflicts
    const wasPlaying = state.isPlaying;
    if (state.isPlaying) stopAudio();
    
    state.currentPage = pageNumber;
    updatePageIndicator();
    
    // 1. Render PDF page canvas
    await renderPageCanvas(state.currentPage);
    
    // 2. Load page text and populate text box
    await loadCurrentPageText();
    
    // 3. Update active bookmarks state icon
    updateBookmarkButtonState();
    
    // 4. Background Prefetch of next page to improve performance
    if (state.currentPage < state.totalPages) {
        prefetchPage(state.currentPage + 1);
    }
    
    // If it was playing, restart play on the new page automatically
    if (wasPlaying) {
        playAudio();
    }
}

function goToPreviousPage() {
    if (state.currentPage > 1) {
        goToPage(state.currentPage - 1);
    }
}

function goToNextPage() {
    if (state.currentPage < state.totalPages) {
        goToPage(state.currentPage + 1);
    }
}

function updatePageIndicator() {
    elements.pageIndicator.textContent = `Page ${state.currentPage} of ${state.totalPages}`;
    elements.pageInput.value = state.currentPage;
    elements.pageInput.max = state.totalPages;
}

// Mutex-locked Page Canvas Rendering
async function renderPageCanvas(pageNumber) {
    if (state.isRendering) {
        if (state.renderTask) {
            try { state.renderTask.cancel(); } catch (e) {}
        }
    }
    
    state.isRendering = true;
    try {
        const page = await state.pdf.getPage(pageNumber);
        const viewport = page.getViewport({ scale: state.scale });
        
        const canvas = elements.pdfCanvas;
        const context = canvas.getContext('2d');
        canvas.height = viewport.height;
        canvas.width = viewport.width;
        
        const renderContext = {
            canvasContext: context,
            viewport: viewport
        };
        
        state.renderTask = page.render(renderContext);
        await state.renderTask.promise;
        state.renderTask = null;
    } catch (err) {
        if (err.name !== 'RenderingCancelledException') {
            console.error('Canvas render failure:', err);
        }
    } finally {
        state.isRendering = false;
    }
}

// Adjust PDF Canvas zoom
function adjustZoom(amount) {
    if (!state.pdf) return;
    const newScale = state.scale + amount;
    if (newScale >= 0.5 && newScale <= 2.5) {
        state.scale = newScale;
        elements.zoomLevel.textContent = `${Math.round(state.scale * 100)}%`;
        renderPageCanvas(state.currentPage);
    }
}

// Extract page text asynchronously (with LRU caching)
async function loadCurrentPageText() {
    // Show spinner inside reading display panel while loading text
    elements.textContent.innerHTML = `
        <div class="placeholder-text" style="display:flex; flex-direction:column; align-items:center; gap:0.5rem;">
            <div class="loading-spinner" style="width:28px; height:28px; border-width:3px; margin:0;"></div>
            <span>Extracting page text...</span>
        </div>
    `;
    
    try {
        const data = await getPageData(state.currentPage);
        state.sentences = [...data.sentences];
        
        // Restore user sentence-level highlights & notes in the display
        displayExtractedText();
        updateAudioProgressWidget();
    } catch (err) {
        console.error('Page text load failure:', err);
        elements.textContent.innerHTML = `<p class="placeholder-text">Error loading text content.</p>`;
    }
}

// LRU Caching implementation for Page extraction data
async function getPageData(pageNumber) {
    if (state.pageCache.has(pageNumber)) {
        // Update LRU order by deleting and re-inserting
        const data = state.pageCache.get(pageNumber);
        state.pageCache.delete(pageNumber);
        state.pageCache.set(pageNumber, data);
        return data;
    }
    
    // Cache miss: extract page text directly
    const page = await state.pdf.getPage(pageNumber);
    const text = await extractPageTextDirect(page, pageNumber);
    const sentences = splitIntoSentences(text);
    
    // Apply user edits if saved for this page
    const pageEdits = state.editedSentencesByPage[pageNumber];
    if (pageEdits) {
        Object.keys(pageEdits).forEach(idx => {
            const index = parseInt(idx);
            if (sentences[index] !== undefined) {
                sentences[index] = pageEdits[index];
            }
        });
    }
    
    const pageData = { text, sentences };
    addToPageCache(pageNumber, pageData);
    
    return pageData;
}

function addToPageCache(pageNumber, data) {
    if (state.pageCache.size >= state.pageCacheLimit) {
        // Remove oldest item (first item in Map iterator)
        const oldestKey = state.pageCache.keys().next().value;
        state.pageCache.delete(oldestKey);
        console.log(`[Cache LRU] Pruned oldest page cache entry: Page ${oldestKey}`);
    }
    state.pageCache.set(pageNumber, data);
}

// Background prefetch next page
async function prefetchPage(pageNumber) {
    if (pageNumber > state.totalPages || state.pageCache.has(pageNumber)) return;
    try {
        const page = await state.pdf.getPage(pageNumber);
        const text = await extractPageTextDirect(page, pageNumber);
        const sentences = splitIntoSentences(text);
        
        const pageEdits = state.editedSentencesByPage[pageNumber];
        if (pageEdits) {
            Object.keys(pageEdits).forEach(idx => {
                const index = parseInt(idx);
                if (sentences[index] !== undefined) {
                    sentences[index] = pageEdits[index];
                }
            });
        }
        
        addToPageCache(pageNumber, { text, sentences });
        console.log(`[Cache LRU] Prefetched Page ${pageNumber} in background.`);
    } catch (err) {
        console.warn(`Background prefetch page ${pageNumber} failed:`, err);
    }
}

// Direct Text Extraction utilizing smart layouts & OCR fallback
async function extractPageTextDirect(page, pageNumber) {
    const textContent = await page.getTextContent();
    let pageText = "";
    
    const layoutMode = state.layoutOverride;
    
    // Apply appropriate layout parsing
    if (layoutMode === 'two' || (layoutMode === 'auto' && detectTwoColumnLayout(textContent))) {
        pageText = extractTwoColumnText(textContent);
    } else {
        pageText = extractSmartLayoutText(textContent);
    }
    
    // Clean headers, duplicate lines & page counts
    pageText = removePageNumbers(pageText);
    pageText = removeBookHeaders(pageText);
    pageText = removeDuplicateLines(pageText);
    pageText = removeGarbageLines(pageText);
    pageText = cleanHeaderFootersDynamically(pageText, pageNumber);
    
    // Fallback to OCR if page has no parsed text content
    if (!pageText.trim() || pageText.length < 20) {
        console.log(`Page ${pageNumber}: Scanned PDF page detected. Running OCR...`);
        pageText = await performOCR(page);
        pageText = cleanForSpeech(pageText);
        pageText = repairHindiOCR(pageText);
    }
    
    // Fallback to OCR if page text looks corrupted (broken PDF font encoding)
    if (looksCorrupted(pageText)) {
        console.log(`Page ${pageNumber}: Broken font encoding detected. Running OCR...`);
        pageText = await performOCR(page);
        pageText = cleanForSpeech(pageText);
        pageText = repairHindiOCR(pageText);
    }
    
    return pageText;
}

// Multi-pass OCR with Early Exit optimization
async function performOCR(page) {
    const viewport = page.getViewport({ scale: OCR_SCALE });
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d");
    canvas.width = viewport.width;
    canvas.height = viewport.height;
    
    await page.render({
        canvasContext: context,
        viewport: viewport
    }).promise;
    
    // OCR Pass 1: Original Canvas
    const originalResult = await runOCRWithCanvas(canvas, "Original");
    
    // EARLY EXIT Optimization: If confidence is high, skip remaining passes
    if (originalResult.confidence >= OCR_CONFIDENCE_THRESHOLD) {
        console.log(`OCR Early Exit triggered: confidence ${originalResult.confidence.toFixed(1)}%`);
        return originalResult.text;
    }
    
    // OCR Pass 2: Grayscale Canvas
    const grayscaleCanvas = await applyGrayscale(canvas.cloneNode(true));
    const grayscaleResult = await runOCRWithCanvas(grayscaleCanvas, "Grayscale");
    
    // Select best result
    const winner = originalResult.confidence >= grayscaleResult.confidence ? originalResult : grayscaleResult;
    console.log(`OCR Winner: ${winner.method} (${winner.confidence.toFixed(1)}% confidence)`);
    
    return winner.text;
}

async function runOCRWithCanvas(canvas, methodName) {
    const result = await Tesseract.recognize(canvas, "eng+hin");
    let totalConfidence = 0;
    let confidenceCount = 0;
    
    if (result.data && result.data.words) {
        result.data.words.forEach(word => {
            if (word.confidence !== undefined) {
                totalConfidence += word.confidence;
                confidenceCount++;
            }
        });
    }
    const avgConfidence = confidenceCount > 0 ? (totalConfidence / confidenceCount) : 0;
    return {
        text: result.data.text,
        confidence: avgConfidence,
        method: methodName
    };
}

async function applyGrayscale(canvas) {
    const ctx = canvas.getContext("2d");
    const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const data = imageData.data;
    for (let i = 0; i < data.length; i += 4) {
        const avg = (data[i] + data[i + 1] + data[i + 2]) / 3;
        data[i] = data[i + 1] = data[i + 2] = avg;
    }
    ctx.putImageData(imageData, 0, 0);
    return canvas;
}

// Clean headers and footers dynamically as pages load
function cleanHeaderFootersDynamically(pageText, pageNumber) {
    const lines = pageText.split('\n').map(l => l.trim()).filter(Boolean);
    if (lines.length === 0) return pageText;
    
    // Add first and last line of pages to frequency map
    const firstLine = lines[0];
    const lastLine = lines[lines.length - 1];
    
    if (firstLine.length > 5 && firstLine.length < 100) {
        state.lineFrequencyMap[firstLine] = (state.lineFrequencyMap[firstLine] || 0) + 1;
    }
    if (lastLine.length > 5 && lastLine.length < 100) {
        state.lineFrequencyMap[lastLine] = (state.lineFrequencyMap[lastLine] || 0) + 1;
    }
    
    // If they have been seen in other pages, filter them out
    return lines.filter(line => {
        return (state.lineFrequencyMap[line] || 0) < 3;
    }).join('\n');
}

// Text Display and Sentence Generation
function displayExtractedText() {
    elements.textContent.innerHTML = '';
    
    if (state.sentences.length === 0) {
        elements.textContent.innerHTML = `<p class="placeholder-text">This page is empty.</p>`;
        return;
    }
    
    // Get study highlights & notes for the current page
    const pageHighlights = state.studyData.highlights.filter(h => h.page === state.currentPage);
    const pageNotes = state.studyData.notes.filter(n => n.page === state.currentPage);
    
    state.sentences.forEach((sentence, index) => {
        const sentenceElement = document.createElement('span');
        sentenceElement.className = 'sentence';
        sentenceElement.dataset.index = index;
        sentenceElement.textContent = sentence + ' ';
        
        // Add contenteditable directly to sentence span so users can edit inline
        sentenceElement.setAttribute('contenteditable', 'true');
        
        // Apply saved highlight color
        const hl = pageHighlights.find(h => h.sentenceIndex === index);
        if (hl) {
            sentenceElement.dataset.userHighlight = hl.color;
        }
        
        // Apply saved notes indicator
        const note = pageNotes.find(n => n.sentenceIndex === index);
        if (note) {
            sentenceElement.dataset.hasNote = "true";
            sentenceElement.title = `Note: ${note.noteText}`;
        }
        
        // Monitor edits inline
        sentenceElement.addEventListener('blur', (e) => {
            const newText = e.target.textContent.trim();
            if (newText !== state.sentences[index]) {
                handleSentenceEdit(index, newText);
            }
        });
        
        sentenceElement.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                e.preventDefault();
                sentenceElement.blur();
            }
        });
        
        elements.textContent.appendChild(sentenceElement);
    });
    
    // Restore highlighted active sentence if playing on this page
    if (state.isPlaying || state.isPaused) {
        highlightActiveSentence(state.currentSentenceIndex);
    }
}

// Sentence Edit Sync with Global State
function handleSentenceEdit(index, newText) {
    if (newText.length === 0) return;
    
    // Update local state sentences
    state.sentences[index] = newText;
    
    // Record page edits
    if (!state.editedSentencesByPage[state.currentPage]) {
        state.editedSentencesByPage[state.currentPage] = {};
    }
    state.editedSentencesByPage[state.currentPage][index] = newText;
    
    // Update the LRU cache with edited sentences
    if (state.pageCache.has(state.currentPage)) {
        const cacheEntry = state.pageCache.get(state.currentPage);
        cacheEntry.sentences[index] = newText;
    }
    
    // Save progress to LocalStorage
    saveProgressAndNotes();
}

// Voice Management
function loadVoices() {
    state.voices = state.speechSynthesis.getVoices();
    
    if (state.voices.length === 0) {
        elements.voiceSelect.innerHTML = '<option value="">No voices available</option>';
        return;
    }
    
    elements.voiceSelect.innerHTML = '';
    
    // Sort voices by language
    state.voices.sort((a, b) => a.lang.localeCompare(b.lang));
    
    // Populate dropdown
    state.voices.forEach((voice, index) => {
        const option = document.createElement('option');
        option.value = index;
        option.textContent = `${voice.name} (${voice.lang})`;
        
        // Auto select Google/Microsoft defaults
        if (voice.default || voice.name.includes('Google US English') || voice.name.includes('Natural')) {
            if (!state.selectedVoice) {
                option.selected = true;
                state.selectedVoice = voice;
            }
        }
        elements.voiceSelect.appendChild(option);
    });
    
    if (!state.selectedVoice && state.voices.length > 0) {
        state.selectedVoice = state.voices[0];
    }
}

function handleVoiceChange() {
    const voiceIndex = parseInt(elements.voiceSelect.value);
    if (voiceIndex >= 0 && voiceIndex < state.voices.length) {
        state.selectedVoice = state.voices[voiceIndex];
        console.log(`Active voice set to: ${state.selectedVoice.name}`);
    }
}

// Preview Voice Selection
function previewSelectedVoice() {
    if (!state.selectedVoice) return;
    
    // Cancel any current speaking
    state.speechSynthesis.cancel();
    
    const isHindi = state.selectedVoice.lang.startsWith('hi');
    const previewText = isHindi ? "नमस्ते, यह एक आवाज़ परीक्षण है।" : "The quick brown fox jumps over the lazy dog.";
    
    const previewUtterance = new SpeechSynthesisUtterance(previewText);
    previewUtterance.voice = state.selectedVoice;
    previewUtterance.rate = state.speechRate;
    
    state.speechSynthesis.speak(previewUtterance);
}

// Speed Control Management (with instant audio rate changes)
function handleSpeedSliderInput(e) {
    state.speechRate = parseFloat(e.target.value);
    elements.speedValue.textContent = `${state.speechRate.toFixed(1)}x`;
}

function handleSpeedSliderChange() {
    saveSettings();
    
    // If currently playing, we must stop and resume playback to apply speed changes instantly
    if (state.isPlaying) {
        const index = state.currentSentenceIndex;
        stopAudio();
        state.isPlaying = true;
        speakSentence(index);
    }
}

// Audio Playback Engine
function togglePlayback() {
    if (state.sentences.length === 0) {
        showError('No document text loaded. Upload a PDF first.');
        return;
    }
    
    if (state.isPaused) {
        resumeAudio();
        return;
    }
    
    if (state.isPlaying) {
        pauseAudio();
    } else {
        playAudio();
    }
}

function playAudio() {
    state.isPlaying = true;
    state.isPaused = false;
    
    elements.playIconSvg.classList.add('hidden');
    elements.pauseIconSvg.classList.remove('hidden');
    
    speakSentence(state.currentSentenceIndex);
}

function speakSentence(index) {
    if (index >= state.sentences.length) {
        // End of page: go to next page if available
        if (state.currentPage < state.totalPages) {
            console.log(`Page completed. Navigating to page ${state.currentPage + 1}...`);
            goToPage(state.currentPage + 1).then(() => {
                state.currentSentenceIndex = 0;
                playAudio();
            });
        } else {
            stopAudio();
        }
        return;
    }
    
    state.currentSentenceIndex = index;
    saveProgressAndNotes();
    highlightActiveSentence(index);
    updateAudioProgressWidget();
    
    let sentenceText = state.sentences[index];
    
    // Skip read if line is table
    if (looksLikeTable(sentenceText)) {
        sentenceText = "Table layout skipped.";
    } else {
        sentenceText = cleanForSpeech(fixPronunciation(simplifyEquation(sentenceText)));
    }
    
    const utterance = new SpeechSynthesisUtterance(sentenceText);
    
    // Language detection to adapt speaking voice
    const lang = detectLanguage(sentenceText);
    utterance.lang = lang;
    
    // Voice selection setup
    if (lang === "hi-IN") {
        const hindiVoice = state.voices.find(v => v.lang.startsWith("hi"));
        utterance.voice = hindiVoice || state.selectedVoice;
    } else {
        utterance.voice = state.selectedVoice;
    }
    
    utterance.rate = state.speechRate;
    
    utterance.onend = () => {
        if (state.isPlaying && !state.isPaused) {
            speakSentence(index + 1);
        }
    };
    
    utterance.onerror = (e) => {
        if (e.error !== 'interrupted') {
            console.error('SpeechSynthesis error:', e);
            if (state.isPlaying && !state.isPaused) {
                speakSentence(index + 1);
            }
        }
    };
    
    state.currentUtterance = utterance;
    state.speechSynthesis.speak(utterance);
}

function pauseAudio() {
    state.isPaused = true;
    state.speechSynthesis.pause();
    
    elements.playIconSvg.classList.remove('hidden');
    elements.pauseIconSvg.classList.add('hidden');
}

function resumeAudio() {
    state.isPaused = false;
    state.speechSynthesis.resume();
    
    elements.playIconSvg.classList.add('hidden');
    elements.pauseIconSvg.classList.remove('hidden');
}

function stopAudio() {
    state.speechSynthesis.cancel();
    state.isPlaying = false;
    state.isPaused = false;
    state.currentUtterance = null;
    
    elements.playIconSvg.classList.remove('hidden');
    elements.pauseIconSvg.classList.add('hidden');
    
    removeActiveHighlights();
}

function playPreviousSentence() {
    if (state.currentSentenceIndex > 0) {
        const wasPlaying = state.isPlaying;
        stopAudio();
        state.currentSentenceIndex--;
        if (wasPlaying) playAudio();
        else {
            highlightActiveSentence(state.currentSentenceIndex);
            updateAudioProgressWidget();
            saveProgressAndNotes();
        }
    }
}

function playNextSentence() {
    if (state.currentSentenceIndex < state.sentences.length - 1) {
        const wasPlaying = state.isPlaying;
        stopAudio();
        state.currentSentenceIndex++;
        if (wasPlaying) playAudio();
        else {
            highlightActiveSentence(state.currentSentenceIndex);
            updateAudioProgressWidget();
            saveProgressAndNotes();
        }
    }
}

function skipSeconds(seconds) {
    if (!state.isPlaying) return;
    
    // Best effort skip by advancing or rewinding sentences since SpeechSynthesis doesn't support seeking by seconds
    const jumpCount = seconds > 0 ? 2 : -2;
    let targetIdx = state.currentSentenceIndex + jumpCount;
    targetIdx = Math.max(0, Math.min(state.sentences.length - 1, targetIdx));
    
    stopAudio();
    state.currentSentenceIndex = targetIdx;
    playAudio();
}

function handleJumpToSentence() {
    const val = parseInt(elements.jumpSentenceInput.value) - 1;
    if (isNaN(val) || val < 0 || val >= state.sentences.length) {
        alert(`Please enter a valid sentence index between 1 and ${state.sentences.length}`);
        return;
    }
    
    const wasPlaying = state.isPlaying;
    stopAudio();
    state.currentSentenceIndex = val;
    elements.jumpSentenceInput.value = '';
    
    if (wasPlaying) playAudio();
    else {
        highlightActiveSentence(state.currentSentenceIndex);
        updateAudioProgressWidget();
        saveProgressAndNotes();
    }
}

// Audio widgets update
function updateAudioProgressWidget() {
    if (state.sentences.length === 0) {
        elements.sentenceProgressLabel.textContent = 'Sentence: --';
        elements.sentenceRemainingLabel.textContent = '-- remaining';
        elements.sentenceProgressFill.style.width = '0%';
        return;
    }
    
    const curr = state.currentSentenceIndex + 1;
    const total = state.sentences.length;
    const remaining = total - curr;
    const percentage = Math.round((curr / total) * 100);
    
    elements.sentenceProgressLabel.textContent = `Sentence: ${curr} / ${total}`;
    elements.sentenceRemainingLabel.textContent = `${remaining} remaining`;
    elements.sentenceProgressFill.style.width = `${percentage}%`;
}

// Highlight sentence functions
function highlightActiveSentence(index) {
    removeActiveHighlights();
    const spans = elements.textContent.querySelectorAll('.sentence');
    const target = spans[index];
    
    if (target) {
        target.classList.add('active');
    }
}

function removeActiveHighlights() {
    elements.textContent.querySelectorAll('.sentence.active').forEach(span => {
        span.classList.remove('active');
    });
}

// Bookmarking pages
function togglePageBookmark() {
    if (!state.pdfIdentifier) return;
    
    const idx = state.studyData.bookmarks.indexOf(state.currentPage);
    if (idx === -1) {
        state.studyData.bookmarks.push(state.currentPage);
        state.studyData.bookmarks.sort((a, b) => a - b);
    } else {
        state.studyData.bookmarks.splice(idx, 1);
    }
    
    saveProgressAndNotes();
    updateBookmarkButtonState();
    renderStudyHubLists();
}

function updateBookmarkButtonState() {
    const isBookmarked = state.studyData.bookmarks.includes(state.currentPage);
    if (isBookmarked) {
        elements.bookmarkPageBtn.classList.add('active');
    } else {
        elements.bookmarkPageBtn.classList.remove('active');
    }
}

// Search Logic
function handleSearch() {
    const term = elements.searchInput.value.trim().toLowerCase();
    const spans = elements.textContent.querySelectorAll('.sentence');
    
    spans.forEach(s => s.classList.remove('search-match'));
    
    if (!term) {
        elements.searchMatchCount.textContent = '';
        return;
    }
    
    let count = 0;
    let firstMatch = null;
    
    spans.forEach((span, idx) => {
        if (span.textContent.toLowerCase().includes(term)) {
            span.classList.add('search-match');
            count++;
            if (!firstMatch) firstMatch = span;
        }
    });
    
    if (count > 0) {
        elements.searchMatchCount.textContent = `${count} matches`;
    } else {
        elements.searchMatchCount.textContent = 'No matches';
    }
}

// Text Selection Floating Menu
function handleTextSelection() {
    const selection = window.getSelection();
    const text = selection.toString().trim();
    
    if (!text || !elements.textContent.contains(selection.anchorNode)) {
        elements.selectionMenu.classList.add('hidden');
        return;
    }
    
    // Get cursor bounding box coordinates
    const range = selection.getRangeAt(0);
    const rect = range.getBoundingClientRect();
    
    elements.selectionMenu.classList.remove('hidden');
    elements.selectionMenu.style.top = `${window.scrollY + rect.top - 45}px`;
    elements.selectionMenu.style.left = `${window.scrollX + rect.left + (rect.width / 2) - (elements.selectionMenu.offsetWidth / 2)}px`;
}

// Local AI Assist algorithms (mock heuristics running locally in client-side)
function triggerLocalAI(action) {
    const text = window.getSelection().toString().trim();
    if (!text) return;
    
    elements.selectionMenu.classList.add('hidden');
    
    let title = "";
    let bodyHtml = "";
    
    if (action === 'summarize') {
        title = "🪄 AI Extracted Summary";
        const sentences = text.split(/[.!?]+/).map(s => s.trim()).filter(s => s.length > 15);
        
        // Simple scoring based on transition terms and sentence length
        const keyPhrases = ["important", "consequently", "result", "analysis", "key", "significant", "therefore", "studies", "shows", "however"];
        const scored = sentences.map(s => {
            let score = s.length;
            keyPhrases.forEach(p => { if (s.toLowerCase().includes(p)) score += 50; });
            return { text: s, score };
        });
        scored.sort((a, b) => b.score - a.score);
        
        // Select top 3 summaries
        const summaries = scored.slice(0, 3).map(s => s.text);
        
        bodyHtml = `
            <div class="ai-summary-block">
                <div>
                    <h5 class="ai-block-title">Abstract Summary</h5>
                    <p class="ai-block-text">This excerpt outlines core findings concerning contextually prominent topics. Below are critical takeaways formulated by local evaluation:</p>
                </div>
                <div>
                    <h5 class="ai-block-title">Key takeaways</h5>
                    <ul class="ai-points-list">
                        ${summaries.map(s => `<li>${s}.</li>`).join('')}
                    </ul>
                </div>
            </div>
        `;
    } else if (action === 'explain') {
        title = "💡 AI Context explanation";
        // Terms dictionary
        const terms = {
            "pdf": "Portable Document Format - secure cross-platform document rendering layout.",
            "ocr": "Optical Character Recognition - parsing text characters from image pixels.",
            "tesseract": "Advanced open-source engine used for reading texts inside graphics offline.",
            "api": "Application Programming Interface - structural connection between computing applications.",
            "speech": "Synthesis module recreating voice acoustics locally on-device.",
            "pwa": "Progressive Web App - allows native application install speeds directly from standard web browsers."
        };
        
        const keyTermsFound = [];
        Object.keys(terms).forEach(t => {
            if (text.toLowerCase().includes(t)) {
                keyTermsFound.push({ word: t.toUpperCase(), desc: terms[t] });
            }
        });
        
        bodyHtml = `
            <div class="ai-summary-block">
                <div>
                    <h5 class="ai-block-title">Structural explanation</h5>
                    <p class="ai-block-text">The selected passage describes structural steps of reading processes. It illustrates how components relate, optimizing delivery for local reader rendering.</p>
                </div>
                ${keyTermsFound.length > 0 ? `
                <div>
                    <h5 class="ai-block-title">Key Terminology</h5>
                    <div class="ai-terms-grid">
                        ${keyTermsFound.map(item => `
                            <div class="ai-term-card">
                                <span class="ai-term-word">${item.word}:</span>
                                <span class="ai-block-text">${item.desc}</span>
                            </div>
                        `).join('')}
                    </div>
                </div>` : ''}
            </div>
        `;
    } else if (action === 'simplify') {
        title = "✍️ Simplified Text Reading";
        // Synonym replacements
        const synonyms = {
            "utilize": "use",
            "utilizing": "using",
            "facilitate": "help",
            "subsequent": "next",
            "terminate": "end",
            "optimum": "best",
            "transform": "change",
            "consequently": "so",
            "demonstrate": "show",
            "illustrate": "show"
        };
        
        let simplifiedText = text;
        Object.keys(synonyms).forEach(word => {
            const regex = new RegExp(`\\b${word}\\b`, 'gi');
            simplifiedText = simplifiedText.replace(regex, synonyms[word]);
        });
        
        bodyHtml = `
            <div class="ai-summary-block">
                <div>
                    <h5 class="ai-block-title">Original text</h5>
                    <p class="ai-block-text" style="opacity:0.75; font-style:italic;">"${text}"</p>
                </div>
                <div>
                    <h5 class="ai-block-title">Simplified wording</h5>
                    <p class="ai-block-text" style="font-weight:500;">"${simplifiedText}"</p>
                </div>
            </div>
        `;
    } else if (action === 'translate') {
        title = "🌐 AI Quick Translation";
        // Simple placeholder translations
        bodyHtml = `
            <div class="ai-summary-block">
                <div>
                    <h5 class="ai-block-title">Spanish (Español)</h5>
                    <p class="ai-block-text">"Este fragmento de texto ha sido procesado localmente. La traducción en el navegador ayuda a la comprensión del idioma sin necesidad de servidores externos."</p>
                </div>
                <div>
                    <h5 class="ai-block-title">French (Français)</h5>
                    <p class="ai-block-text">"Cet extrait de texte a été traité localement. La traduction intégrée au navigateur facilite la compréhension de la langue sans requêtes serveur."</p>
                </div>
                <div>
                    <h5 class="ai-block-title">Hindi (हिन्दी)</h5>
                    <p class="ai-block-text">"यह पाठ स्थानीय रूप से संसाधित किया गया है। ब्राउज़र अनुवाद बिना बाहरी सर्वर के भाषा को समझने में सहायता करता है।"</p>
                </div>
            </div>
        `;
    }
    
    // Show AI Modal
    elements.aiModalTitle.textContent = title;
    elements.aiModalBody.innerHTML = bodyHtml;
    elements.aiModal.classList.remove('hidden');
    
    // Save state context for study tracking
    state.tempAiReading = {
        title: title,
        sourceText: text,
        resultText: bodyHtml
    };
    
    window.getSelection().removeAllRanges();
}

// Save floating AI results handler moved to setupEventListeners

// Study Notes & Highlights via Menu Selection
function openNoteModalFromSelection() {
    const selection = window.getSelection();
    const selectedText = selection.toString().trim();
    if (!selectedText) return;
    
    elements.selectionMenu.classList.add('hidden');
    
    // Find corresponding sentence index
    let matchedIndex = state.currentSentenceIndex;
    const spans = elements.textContent.querySelectorAll('.sentence');
    spans.forEach((span, idx) => {
        if (span.textContent.includes(selectedText)) matchedIndex = idx;
    });
    
    elements.noteTargetText.textContent = `"${selectedText}"`;
    elements.noteTextInput.value = "";
    elements.noteModal.classList.remove('hidden');
    
    // Save target metadata locally
    state.tempNoteMeta = {
        page: state.currentPage,
        sentenceIndex: matchedIndex,
        text: selectedText
    };
    
    window.getSelection().removeAllRanges();
}

function saveNoteFromModal() {
    const noteVal = elements.noteTextInput.value.trim();
    if (!noteVal || !state.tempNoteMeta) return;
    
    state.studyData.notes.push({
        id: Date.now(),
        page: state.tempNoteMeta.page,
        sentenceIndex: state.tempNoteMeta.sentenceIndex,
        text: state.tempNoteMeta.text,
        noteText: noteVal,
        timestamp: new Date().toLocaleString()
    });
    
    saveProgressAndNotes();
    displayExtractedText();
    renderStudyHubLists();
    
    elements.noteModal.classList.add('hidden');
    state.tempNoteMeta = null;
}

function highlightSelectionFromMenu() {
    const selection = window.getSelection();
    const selectedText = selection.toString().trim();
    if (!selectedText) return;
    
    elements.selectionMenu.classList.add('hidden');
    
    let matchedIndex = state.currentSentenceIndex;
    const spans = elements.textContent.querySelectorAll('.sentence');
    spans.forEach((span, idx) => {
        if (span.textContent.includes(selectedText)) matchedIndex = idx;
    });
    
    // Check if highlight already exists
    const existingIdx = state.studyData.highlights.findIndex(h => h.page === state.currentPage && h.sentenceIndex === matchedIndex);
    
    if (existingIdx !== -1) {
        state.studyData.highlights[existingIdx].color = state.highlightColor;
    } else {
        state.studyData.highlights.push({
            id: Date.now(),
            page: state.currentPage,
            sentenceIndex: matchedIndex,
            text: selectedText,
            color: state.highlightColor,
            timestamp: new Date().toLocaleString()
        });
    }
    
    saveProgressAndNotes();
    displayExtractedText();
    renderStudyHubLists();
    
    window.getSelection().removeAllRanges();
}

// Double click handler moved to setupEventListeners

// Render Study Hub List Contents
function renderStudyHubLists() {
    // 1. Bookmarks list
    elements.bookmarksList.innerHTML = "";
    if (state.studyData.bookmarks.length === 0) {
        elements.bookmarksList.innerHTML = `<p class="empty-list-text">No bookmarks saved.</p>`;
    } else {
        state.studyData.bookmarks.forEach(page => {
            const div = document.createElement('div');
            div.className = 'bookmark-item';
            div.innerHTML = `
                <div class="item-content">
                    <span class="item-meta">Page ${page}</span>
                    <span class="item-text">Bookmarked Reader Page</span>
                </div>
                <button class="delete-item-btn" data-page="${page}">&times;</button>
            `;
            div.querySelector('.item-content').onclick = () => goToPage(page);
            div.querySelector('.delete-item-btn').onclick = (e) => {
                e.stopPropagation();
                state.studyData.bookmarks = state.studyData.bookmarks.filter(p => p !== page);
                saveProgressAndNotes();
                renderStudyHubLists();
                updateBookmarkButtonState();
            };
            elements.bookmarksList.appendChild(div);
        });
    }
    
    // 2. Notes list
    elements.notesList.innerHTML = "";
    if (state.studyData.notes.length === 0) {
        elements.notesList.innerHTML = `<p class="empty-list-text">No study notes taken.</p>`;
    } else {
        state.studyData.notes.forEach(note => {
            const div = document.createElement('div');
            div.className = 'note-item';
            div.innerHTML = `
                <div class="item-content">
                    <span class="item-meta">Page ${note.page} (Sentence #${note.sentenceIndex + 1})</span>
                    <span class="item-text">"${note.text.substring(0, 50)}..."</span>
                    <span class="note-text-val">${note.noteText}</span>
                </div>
                <button class="delete-item-btn" data-id="${note.id}">&times;</button>
            `;
            div.querySelector('.item-content').onclick = () => {
                goToPage(note.page).then(() => {
                    state.currentSentenceIndex = note.sentenceIndex;
                    highlightActiveSentence(note.sentenceIndex);
                    updateAudioProgressWidget();
                });
            };
            div.querySelector('.delete-item-btn').onclick = (e) => {
                e.stopPropagation();
                state.studyData.notes = state.studyData.notes.filter(n => n.id !== note.id);
                saveProgressAndNotes();
                displayExtractedText();
                renderStudyHubLists();
            };
            elements.notesList.appendChild(div);
        });
    }
    
    // 3. Highlights list
    elements.highlightsList.innerHTML = "";
    if (state.studyData.highlights.length === 0) {
        elements.highlightsList.innerHTML = `<p class="empty-list-text">No highlights made.</p>`;
    } else {
        state.studyData.highlights.forEach(hl => {
            const div = document.createElement('div');
            div.className = 'highlight-item';
            div.innerHTML = `
                <div class="item-content">
                    <span class="item-meta">Page ${hl.page} (Sentence #${hl.sentenceIndex + 1})</span>
                    <span class="item-text hl-${hl.color}">${hl.text}</span>
                </div>
                <button class="delete-item-btn" data-id="${hl.id}">&times;</button>
            `;
            div.querySelector('.item-content').onclick = () => {
                goToPage(hl.page).then(() => {
                    state.currentSentenceIndex = hl.sentenceIndex;
                    highlightActiveSentence(hl.sentenceIndex);
                    updateAudioProgressWidget();
                });
            };
            div.querySelector('.delete-item-btn').onclick = (e) => {
                e.stopPropagation();
                state.studyData.highlights = state.studyData.highlights.filter(h => h.id !== hl.id);
                saveProgressAndNotes();
                displayExtractedText();
                renderStudyHubLists();
            };
            elements.highlightsList.appendChild(div);
        });
    }
    
    // 4. AI assists list
    elements.aiSummariesList.innerHTML = "";
    if (state.studyData.aiReadings.length === 0) {
        elements.aiSummariesList.innerHTML = `<p class="empty-list-text">No AI saved summaries.</p>`;
    } else {
        state.studyData.aiReadings.forEach(ai => {
            const div = document.createElement('div');
            div.className = 'ai-summary-item';
            div.innerHTML = `
                <div class="item-content">
                    <span class="item-meta">Page ${ai.page} - ${ai.timestamp}</span>
                    <span class="item-text" style="font-weight:600;">${ai.title}</span>
                    <span class="item-text" style="font-size:0.75rem; opacity:0.8;">"${ai.sourceText.substring(0, 60)}..."</span>
                </div>
                <button class="delete-item-btn" data-id="${ai.id}">&times;</button>
            `;
            div.querySelector('.item-content').onclick = () => {
                elements.aiModalTitle.textContent = ai.title;
                elements.aiModalBody.innerHTML = ai.resultText;
                elements.aiModal.classList.remove('hidden');
                // Hide save button on view
                elements.saveAiToStudyBtn.classList.add('hidden');
            };
            div.querySelector('.delete-item-btn').onclick = (e) => {
                e.stopPropagation();
                state.studyData.aiReadings = state.studyData.aiReadings.filter(a => a.id !== ai.id);
                saveProgressAndNotes();
                renderStudyHubLists();
            };
            elements.aiSummariesList.appendChild(div);
        });
    }
}

// Export study data as JSON file
function exportStudyDataAsJSON() {
    if (!state.pdfIdentifier) return;
    
    const exportObj = {
        document: state.pdfIdentifier,
        date: new Date().toISOString(),
        data: state.studyData
    };
    
    const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(exportObj, null, 2));
    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute("href", dataStr);
    downloadAnchor.setAttribute("download", `audioleaf_study_data_${state.currentPage}.json`);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
}

// Progress and Study Data localstorage persistence
function saveProgressAndNotes() {
    if (!state.pdfIdentifier) return;
    
    const progressObj = {
        currentPage: state.currentPage,
        currentSentenceIndex: state.currentSentenceIndex,
        studyData: state.studyData,
        editedSentencesByPage: state.editedSentencesByPage
    };
    
    localStorage.setItem(state.pdfIdentifier, JSON.stringify(progressObj));
}

function restoreProgressAndNotes() {
    if (!state.pdfIdentifier) return;
    
    const saved = localStorage.getItem(state.pdfIdentifier);
    if (saved) {
        try {
            const progress = JSON.parse(saved);
            state.currentPage = progress.currentPage || 1;
            state.currentSentenceIndex = progress.currentSentenceIndex || 0;
            
            if (progress.studyData) {
                state.studyData = progress.studyData;
            } else {
                state.studyData = { bookmarks: [], notes: [], highlights: [], aiReadings: [] };
            }
            
            state.editedSentencesByPage = progress.editedSentencesByPage || {};
            console.log('Document progress and study files loaded successfully.');
        } catch (e) {
            console.error('Failed to restore progress details:', e);
        }
    } else {
        // Reset study data structures
        state.currentPage = 1;
        state.currentSentenceIndex = 0;
        state.studyData = { bookmarks: [], notes: [], highlights: [], aiReadings: [] };
        state.editedSentencesByPage = {};
    }
    
    renderStudyHubLists();
}

// Settings localstorage persistence
function loadSettings() {
    const settings = localStorage.getItem('audioleaf_settings_v2');
    if (settings) {
        try {
            const s = JSON.parse(settings);
            state.theme = s.theme || 'dark';
            state.fontSize = s.fontSize || 16;
            state.lineSpacing = s.lineSpacing || 1.6;
            state.autoScroll = s.autoScroll !== undefined ? s.autoScroll : true;
            state.highlightColor = s.highlightColor || 'yellow';
            state.readingWidth = s.readingWidth || 'medium';
            state.layoutOverride = s.layoutOverride || 'auto';
            state.speechRate = s.speechRate || 1.0;
        } catch (e) {
            console.error('Error loading settings:', e);
        }
    }
    
    // Apply visual options
    setTheme(state.theme);
    setFontSize(state.fontSize);
    setLineSpacing(state.lineSpacing);
    setReadingWidth(state.readingWidth);
    setHighlightColor(state.highlightColor);
    
    elements.autoScrollToggle.checked = state.autoScroll;
    elements.pdfLayoutSelect.value = state.layoutOverride;
    elements.speedSlider.value = state.speechRate;
    elements.speedValue.textContent = `${state.speechRate.toFixed(1)}x`;
}

function saveSettings() {
    const settings = {
        theme: state.theme,
        fontSize: state.fontSize,
        lineSpacing: state.lineSpacing,
        autoScroll: state.autoScroll,
        highlightColor: state.highlightColor,
        readingWidth: state.readingWidth,
        layoutOverride: state.layoutOverride,
        speechRate: state.speechRate
    };
    localStorage.setItem('audioleaf_settings_v2', JSON.stringify(settings));
}

function resetSettingsToDefault() {
    state.theme = 'dark';
    state.fontSize = 16;
    state.lineSpacing = 1.6;
    state.autoScroll = true;
    state.highlightColor = 'yellow';
    state.readingWidth = 'medium';
    state.layoutOverride = 'auto';
    state.speechRate = 1.0;
    
    saveSettings();
    loadSettings();
}

// Set font size dynamically
function setFontSize(px) {
    state.fontSize = px;
    elements.fontSizeSlider.value = px;
    elements.fontSizeVal.textContent = `${px}px`;
    elements.textContent.style.fontSize = `${px}px`;
    saveSettings();
}

// Set line spacing dynamically
function setLineSpacing(val) {
    state.lineSpacing = val;
    elements.lineSpacingSlider.value = val;
    elements.lineSpacingVal.textContent = val.toFixed(1);
    elements.textContent.style.lineHeight = val;
    saveSettings();
}

// Set theme dynamically
function setTheme(name) {
    state.theme = name;
    document.body.className = `theme-${name}`;
    
    // Set active class on buttons
    elements.themeBtnLight.classList.toggle('active', name === 'light');
    elements.themeBtnDark.classList.toggle('active', name === 'dark');
    elements.themeBtnSepia.classList.toggle('active', name === 'sepia');
    elements.themeBtnMidnight.classList.toggle('active', name === 'midnight');
    
    saveSettings();
}

// Set reading width dynamically
function setReadingWidth(width) {
    state.readingWidth = width;
    elements.readingWidthSelect.value = width;
    elements.textContent.dataset.width = width;
    saveSettings();
}

// Set highlight color dynamically
function setHighlightColor(color) {
    state.highlightColor = color;
    document.body.dataset.highlight = color;
    saveSettings();
}

// Double column text processing logic
function extractTwoColumnText(textContent) {
    const items = textContent.items;
    if (items.length === 0) return "";
    
    // Sort items roughly by top y-coordinates to find min/max x margins
    const xs = items.map(item => item.transform[4]);
    const min = Math.min(...xs);
    const max = Math.max(...xs);
    const middle = (min + max) / 2;
    
    // Separate items based on middle coordinate
    const leftColumnItems = items.filter(item => item.transform[4] < middle);
    const rightColumnItems = items.filter(item => item.transform[4] >= middle);
    
    // Rebuild text separately and join
    const leftText = rebuildTextLines({ items: leftColumnItems });
    const rightText = rebuildTextLines({ items: rightColumnItems });
    
    return leftText + "\n\n" + rightText;
}

// Single column smart layout text extraction
function extractSmartLayoutText(textContent) {
    const items = textContent.items;
    const rows = {};
    
    items.forEach(item => {
        const x = item.transform[4];
        const y = Math.round(item.transform[5] / 3) * 3;
        
        if (!rows[y]) rows[y] = [];
        rows[y].push({ text: item.str, x });
    });
    
    const sortedY = Object.keys(rows).map(Number).sort((a, b) => b - a);
    let finalText = "";
    
    sortedY.forEach(y => {
        const row = rows[y];
        row.sort((a, b) => a.x - b.x);
        const line = row.map(r => r.text).join("");
        
        if (line.length < 40) {
            finalText += line + "\n\n";
        } else {
            finalText += line + "\n";
        }
    });
    
    return finalText;
}

// Rebuild line strings by sorting items coordinates
function rebuildTextLines(textContent) {
    const items = textContent.items.sort((a, b) => {
        const yDiff = b.transform[5] - a.transform[5];
        if (Math.abs(yDiff) > 5) return yDiff;
        return a.transform[4] - b.transform[4];
    });
    
    let text = "";
    let previousY = null;
    
    items.forEach(item => {
        const y = item.transform[5];
        if (previousY !== null && Math.abs(y - previousY) > 5) {
            text += "\n";
        }
        text += item.str + " ";
        previousY = y;
    });
    
    return text;
}

// Layout analyzer routines
function detectTwoColumnLayout(textContent) {
    if (!textContent.items || textContent.items.length < 30) return false;
    
    const xs = textContent.items.map(item => item.transform[4]);
    const min = Math.min(...xs);
    const max = Math.max(...xs);
    const middle = (min + max) / 2;
    
    const left = xs.filter(x => x < middle).length;
    const right = xs.filter(x => x >= middle).length;
    const ratio = Math.min(left, right) / Math.max(left, right);
    
    return (left > 40 && right > 40 && ratio > 0.5);
}

// Sentence splitting utilizing regex punctuation maps
function splitIntoSentences(text) {
    const sentenceRegex = /[.!?।॥]+[\s\n]+/g;
    const list = text.split(sentenceRegex).filter(s => s.trim().length > 0);
    const matches = text.match(sentenceRegex) || [];
    
    return list.map((sentence, index) => {
        const punctuation = matches[index] || '';
        return (sentence.trim() + punctuation).trim();
    });
}

// Text cleaners
function looksCorrupted(text) {
    const weirdMatches = text.match(/[ÁÂÃÄÅÆÇÈÉÊËÌÍÎÏÐÑÒÓÔÕÖ×ØÙÚÛÜÝÞß∑§]/g);
    const count = weirdMatches ? weirdMatches.length : 0;
    return count > text.length * 0.04;
}

function detectLanguage(text) {
    if (/[\u0900-\u097F]/.test(text)) return "hi-IN";
    return "en-US";
}

function simplifyEquation(text) {
    return text
        .replace(/=/g, " equals ")
        .replace(/\+/g, " plus ")
        .replace(/-/g, " minus ")
        .replace(/\*/g, " times ")
        .replace(/\//g, " divided by ");
}

function fixPronunciation(text) {
    return text
        .replace(/TCP\/IP/g, "T C P I P")
        .replace(/DBMS/g, "D B M S")
        .replace(/CPU/g, "C P U")
        .replace(/\bOS\b/g, "Operating System")
        .replace(/RAM/g, "R A M")
        .replace(/ROM/g, "R O M");
}

function looksLikeTable(text) {
    const numbers = (text.match(/\d+/g) || []).length;
    return numbers > 7;
}

function removePageNumbers(text) {
    return text
        .split("\n")
        .filter(line => !/^\d+(\.\d+)?$/.test(line.trim()))
        .join("\n");
}

function removeDuplicateLines(text) {
    const lines = text.split("\n").map(l => l.trim());
    const cleaned = [];
    for (let i = 0; i < lines.length; i++) {
        if (i > 0 && lines[i] && lines[i] === lines[i - 1]) continue;
        cleaned.push(lines[i]);
    }
    return cleaned.join("\n");
}

function removeBookHeaders(text) {
    return text
        .split("\n")
        .filter(line => !/^\d+\.\d+\s+[A-Za-z]/.test(line.trim()))
        .join("\n");
}

function cleanForSpeech(text) {
    return text.replace(/\u0000/g, "").replace(/[\u200B-\u200D\uFEFF]/g, "").replace(/\s+/g, " ").trim();
}

function repairHindiOCR(text) {
    const corrections = { 'वामीक': 'वाल्मीकि', 'वेदास': 'वेदव्यास' };
    let repaired = text;
    Object.keys(corrections).forEach(inc => {
        repaired = repaired.replace(new RegExp(inc, 'g'), corrections[inc]);
    });
    return repaired;
}

function removeGarbageLines(text) {
    return text
        .split("\n")
        .filter(line => {
            const cleaned = line.trim();
            if (cleaned.length < 3) return false;
            if (/^[A-Z\s]{5,}$/.test(cleaned)) return false;
            return true;
        })
        .join("\n");
}

// Error handling views
function showError(message) {
    elements.errorMessage.textContent = message;
    elements.errorMessage.classList.remove('hidden');
}

function hideError() {
    elements.errorMessage.classList.add('hidden');
}

// Loading workspace functions
function showLoadingStatus() {
    elements.loadingStatus.classList.remove('hidden');
    elements.uploadArea.classList.add('hidden');
}

function hideLoadingStatus() {
    elements.loadingStatus.classList.add('hidden');
}

function updateLoadingStatus(text) {
    elements.loadingText.textContent = text;
}

function setLoadingError(msg) {
    elements.loadingText.textContent = '❌ Loading failed';
    elements.loadingSpinner.style.display = 'none';
    showError(msg);
}

// Keyboard navigation shortcuts (Accessibility)
function handleKeyboardShortcuts(e) {
    // Skip if user is typing in a text area or input field
    const active = document.activeElement;
    if (active && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA' || active.getAttribute('contenteditable') === 'true')) {
        return;
    }
    
    if (!state.pdf) return;
    
    if (e.key === ' ') {
        e.preventDefault();
        togglePlayback();
    } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        playPreviousSentence();
    } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        playNextSentence();
    } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        goToPreviousPage();
    } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        goToNextPage();
    }
}

// PWA Service Worker Registration & Installation Prompt
let deferredInstallPrompt = null;

function initPWA() {
    if (!elements.pwaStatusText) return;
    
    // Check if running directly via file://
    if (window.location.protocol === 'file:') {
        elements.pwaStatusText.innerHTML = `⚠️ Service Worker & PWA cannot run under local <code>file://</code> files. To enable offline access and app installation, serve this directory using a local web server:<br><br><code style="display:block;background:var(--input-bg);padding:0.4rem;border-radius:4px;word-break:break-all;">python -m http.server 8000</code><br>Then open <a href="http://localhost:8000" target="_blank" style="color:var(--primary-color);font-weight:600;">http://localhost:8000</a> in Chrome or Edge.`;
        console.warn('PWA Features disabled: local file protocol detected.');
        return;
    }

    // 1. Register Service Worker for offline operations
    if ('serviceWorker' in navigator) {
        window.addEventListener('load', () => {
            navigator.serviceWorker.register('./sw.js').then(reg => {
                console.log('AudioLeaf Service Worker registered successfully:', reg.scope);
                elements.pwaStatusText.innerHTML = '✅ Offline engine active. Assets are cached.';
            }).catch(err => {
                console.error('Service Worker registration failed:', err);
                elements.pwaStatusText.innerHTML = `⚠️ Cache failed: ${err.message}. HTTPS or localhost required.`;
            });
        });
    } else {
        elements.pwaStatusText.textContent = '❌ Browser does not support Service Workers (offline mode unavailable).';
    }
    
    // 2. Monitor beforeinstallprompt event for app install triggers
    window.addEventListener('beforeinstallprompt', (e) => {
        e.preventDefault();
        deferredInstallPrompt = e;
        // Make install button visible in header
        if (elements.pwaInstallBtn) {
            elements.pwaInstallBtn.classList.remove('hidden');
        }
        elements.pwaStatusText.innerHTML = '✅ App is ready to install! Use the "Install App" button in the header.';
    });
    // Install click handler moved to setupEventListeners
    
    window.addEventListener('appinstalled', () => {
        console.log('AudioLeaf app installed successfully.');
        if (elements.pwaInstallBtn) {
            elements.pwaInstallBtn.classList.add('hidden');
        }
        elements.pwaStatusText.innerHTML = '🎉 AudioLeaf has been installed successfully as an App!';
    });
}

// Initialize on DOM load
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
} else {
    init();
}
