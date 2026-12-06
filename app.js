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
    // Layout & OCR Settings
    layoutOverride: 'auto', // auto, single, two
    ocrLanguage: 'auto',    // auto, eng, hin+eng, ara+eng, chi_sim+eng, etc.
    detectedAutoOcrLang: null,
    isImageDocument: false,
    imageSource: null,
    imageObjectUrl: null,
    forceOcrPages: new Set(),
    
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
const OCR_CONFIDENCE_THRESHOLD = 86.0; // Early exit threshold
const OCR_MAX_DIMENSION = 3200; // Safe canvas upper bound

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
        ocrLangSelect: document.getElementById('ocrLangSelect'),
        reRunOcrBtn: document.getElementById('reRunOcrBtn'),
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

    if (elements.ocrLangSelect) {
        elements.ocrLangSelect.addEventListener('change', (e) => {
            state.ocrLanguage = e.target.value;
            state.detectedAutoOcrLang = null;
            saveSettings();
            if (state.pdf) {
                state.pageCache.clear();
                loadCurrentPageText();
            }
        });
    }

    if (elements.reRunOcrBtn) {
        elements.reRunOcrBtn.addEventListener('click', () => {
            if (!state.pdf) return;
            state.forceOcrPages.add(state.currentPage);
            state.pageCache.delete(state.currentPage);
            loadCurrentPageText();
        });
    }
    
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
    const fileNameLower = (file.name || '').toLowerCase();
    const isPdf = file.type === 'application/pdf' || fileNameLower.endsWith('.pdf');
    const isImage = file.type.startsWith('image/') || /\.(png|jpe?g|webp|bmp|gif|tiff?)$/i.test(fileNameLower);

    if (!isPdf && !isImage) {
        showError('Invalid file type. Please upload a PDF or an image/photo (JPG, PNG, WebP, BMP).');
        return;
    }

    // Revoke previous image object URL if any
    if (state.imageObjectUrl) {
        URL.revokeObjectURL(state.imageObjectUrl);
        state.imageObjectUrl = null;
    }
    state.imageSource = null;
    state.isImageDocument = isImage;
    state.detectedAutoOcrLang = null;
    state.forceOcrPages.clear();

    // Create identifier for saving reading state & progress per document
    state.pdfIdentifier = `audioleaf_v2_${file.name.replace(/\s+/g, '_')}_${file.size}`;

    hideError();
    if (isImage) {
        loadImageDocument(file);
    } else {
        loadPDF(file);
    }
}

// Direct Image / Photo Document Loading
async function loadImageDocument(file) {
    try {
        showLoadingStatus();
        updateLoadingStatus('🖼️ Loading photo for enhanced OCR...');

        const objectUrl = URL.createObjectURL(file);
        state.imageObjectUrl = objectUrl;

        const img = new Image();
        img.src = objectUrl;
        await img.decode();

        state.imageSource = img;
        state.pdf = { numPages: 1 };
        state.totalPages = 1;
        state.pageCache.clear();
        state.editedSentencesByPage = {};
        state.lineFrequencyMap = {};

        restoreProgressAndNotes();
        state.currentPage = 1;

        hideLoadingStatus();
        elements.uploadArea.classList.add('hidden');
        elements.reader.classList.remove('hidden');

        await goToPage(1);
    } catch (err) {
        console.error('Error loading image:', err);
        setLoadingError('Could not load this image file. Please try another photo.');
    }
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
        const canvas = elements.pdfCanvas;
        const context = canvas.getContext('2d');

        if (state.isImageDocument && state.imageSource) {
            const img = state.imageSource;
            canvas.width = Math.max(1, Math.round(img.naturalWidth * state.scale));
            canvas.height = Math.max(1, Math.round(img.naturalHeight * state.scale));
            context.imageSmoothingEnabled = true;
            context.imageSmoothingQuality = 'high';
            context.drawImage(img, 0, 0, canvas.width, canvas.height);
        } else {
            const page = await state.pdf.getPage(pageNumber);
            const viewport = page.getViewport({ scale: state.scale });
            canvas.height = viewport.height;
            canvas.width = viewport.width;

            const renderContext = {
                canvasContext: context,
                viewport: viewport
            };

            state.renderTask = page.render(renderContext);
            await state.renderTask.promise;
            state.renderTask = null;
        }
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
    let text;
    if (state.isImageDocument && state.imageSource) {
        text = await extractPageTextDirect(null, pageNumber);
    } else {
        const page = await state.pdf.getPage(pageNumber);
        text = await extractPageTextDirect(page, pageNumber);
    }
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
    if (state.isImageDocument || pageNumber > state.totalPages || state.pageCache.has(pageNumber)) return;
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
    // Direct image / photo upload or user-forced OCR
    if ((state.isImageDocument && state.imageSource) || state.forceOcrPages.has(pageNumber)) {
        let ocrText = await performOCR(page, state.imageSource);
        ocrText = normalizeOcrText(ocrText);
        return repairHindiOCR(ocrText);
    }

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
    
    // Fallback to OCR if page has no parsed text content or looks corrupted (broken PDF font encoding)
    if (!pageText.trim() || pageText.trim().length < 20 || looksCorrupted(pageText)) {
        const reason = looksCorrupted(pageText) ? 'Broken font encoding' : 'Scanned PDF page';
        console.log(`Page ${pageNumber}: ${reason} detected. Running enhanced OCR...`);
        pageText = await performOCR(page, null, pageText);
        pageText = normalizeOcrText(pageText);
        pageText = repairHindiOCR(pageText);
    }
    
    return pageText;
}

// Persistent Tesseract worker for fast multi-pass & multi-page OCR
let ocrWorker = null;
let ocrWorkerLang = null;

async function getOcrWorker(lang) {
    if (ocrWorker && ocrWorkerLang === lang) {
        return ocrWorker;
    }
    if (ocrWorker) {
        try {
            await ocrWorker.reinitialize(lang);
            ocrWorkerLang = lang;
            return ocrWorker;
        } catch (err) {
            console.warn('Worker reinitialize failed, recreating worker:', err);
            try { await ocrWorker.terminate(); } catch (e) {}
            ocrWorker = null;
            ocrWorkerLang = null;
        }
    }
    const oem = (Tesseract.OEM && Tesseract.OEM.LSTM_ONLY !== undefined) ? Tesseract.OEM.LSTM_ONLY : 1;
    ocrWorker = await Tesseract.createWorker(lang, oem);
    ocrWorkerLang = lang;
    return ocrWorker;
}

// Map OSD script names or browser locale to Tesseract language codes
const SCRIPT_TO_TESSERACT = {
    Latin: 'eng',
    Devanagari: 'hin+eng',
    Arabic: 'ara+eng',
    Cyrillic: 'rus+eng',
    Han: 'chi_sim+eng',
    HanS: 'chi_sim+eng',
    HanT: 'chi_tra+eng',
    Japanese: 'jpn+eng',
    Hangul: 'kor+eng',
    Bengali: 'ben+eng',
    Tamil: 'tam+eng',
    Telugu: 'tel+eng',
    Gujarati: 'guj+eng',
    Kannada: 'kan+eng',
    Malayalam: 'mal+eng',
    Gurmukhi: 'pan+eng',
    Thai: 'tha+eng',
    Greek: 'ell+eng',
    Hebrew: 'heb+eng'
};

function getBrowserFallbackOcrLang() {
    const navLang = (navigator.language || 'en').toLowerCase().split('-')[0];
    const map = {
        en: 'eng', hi: 'hin+eng', es: 'spa', fr: 'fra', de: 'deu',
        it: 'ita', pt: 'por', nl: 'nld', pl: 'pol', tr: 'tur',
        vi: 'vie', id: 'ind', ru: 'rus+eng', uk: 'ukr+eng', ar: 'ara+eng',
        fa: 'fas+eng', ur: 'urd+eng', he: 'heb+eng', zh: 'chi_sim+eng',
        ja: 'jpn+eng', ko: 'kor+eng', bn: 'ben+eng', ta: 'tam+eng',
        te: 'tel+eng', mr: 'mar+eng', gu: 'guj+eng', kn: 'kan+eng',
        ml: 'mal+eng', pa: 'pan+eng', ne: 'nep+eng', th: 'tha+eng', el: 'ell+eng'
    };
    return map[navLang] || 'eng';
}

async function resolveOcrLanguage(canvas, hintText = '') {
    if (state.ocrLanguage && state.ocrLanguage !== 'auto') {
        return state.ocrLanguage;
    }
    if (state.detectedAutoOcrLang) {
        return state.detectedAutoOcrLang;
    }

    // Check if hintText already reveals a non-Latin script
    if (hintText) {
        const detected = detectLanguage(hintText);
        if (detected !== 'en-US') {
            const ttsToTess = {
                'hi-IN': 'hin+eng', 'ar-SA': 'ara+eng', 'bn-IN': 'ben+eng',
                'ta-IN': 'tam+eng', 'te-IN': 'tel+eng', 'gu-IN': 'guj+eng',
                'kn-IN': 'kan+eng', 'ml-IN': 'mal+eng', 'pa-IN': 'pan+eng',
                'zh-CN': 'chi_sim+eng', 'ja-JP': 'jpn+eng', 'ko-KR': 'kor+eng',
                'ru-RU': 'rus+eng', 'el-GR': 'ell+eng', 'th-TH': 'tha+eng',
                'he-IL': 'heb+eng'
            };
            if (ttsToTess[detected]) return ttsToTess[detected];
        }
    }

    // Try Tesseract OSD script detection with a short timeout
    if (typeof Tesseract.detect === 'function') {
        try {
            const osdPromise = Tesseract.detect(canvas);
            const timeoutPromise = new Promise((_, reject) =>
                setTimeout(() => reject(new Error('OSD timeout')), 6000)
            );
            const osdResult = await Promise.race([osdPromise, timeoutPromise]);
            const script = osdResult && osdResult.data && osdResult.data.script;
            const scriptConf = osdResult && osdResult.data && osdResult.data.script_confidence;
            if (script && SCRIPT_TO_TESSERACT[script] && (scriptConf === undefined || scriptConf > 0.5)) {
                console.log(`[OCR Auto-Detect] Script detected: ${script} -> ${SCRIPT_TO_TESSERACT[script]}`);
                if (script === 'Latin') {
                    // Use browser locale if it's a Latin-script language, otherwise eng
                    const navLang = (navigator.language || 'en').toLowerCase().split('-')[0];
                    const latinMap = { es: 'spa', fr: 'fra', de: 'deu', it: 'ita', pt: 'por', nl: 'nld', pl: 'pol', tr: 'tur', vi: 'vie', id: 'ind' };
                    return latinMap[navLang] || 'eng';
                }
                return SCRIPT_TO_TESSERACT[script];
            }
        } catch (err) {
            console.warn('[OCR Auto-Detect] OSD unavailable, using fallback:', err.message);
        }
    }

    return getBrowserFallbackOcrLang();
}

// Render PDF page or Image into a high-res, white-padded working canvas
async function buildOcrSourceCanvas(page, imageSource) {
    const padding = 20;
    let srcWidth, srcHeight;
    let drawFn;

    if (imageSource) {
        const w = imageSource.naturalWidth || imageSource.width;
        const h = imageSource.naturalHeight || imageSource.height;
        // Upscale small/blurred photos so Tesseract LSTM gets crisp ~2000px width
        let scale = w < 1800 ? Math.min(2.5, 2000 / Math.max(1, w)) : 1.0;
        const maxDim = Math.max(w * scale, h * scale);
        if (maxDim > OCR_MAX_DIMENSION) {
            scale *= OCR_MAX_DIMENSION / maxDim;
        }
        srcWidth = Math.max(1, Math.round(w * scale));
        srcHeight = Math.max(1, Math.round(h * scale));
        drawFn = (ctx) => {
            ctx.imageSmoothingEnabled = true;
            ctx.imageSmoothingQuality = 'high';
            ctx.drawImage(imageSource, padding, padding, srcWidth, srcHeight);
        };
    } else {
        const baseViewport = page.getViewport({ scale: 1.0 });
        let scale = Math.min(4.0, Math.max(2.5, 2000 / Math.max(1, baseViewport.width)));
        const maxDim = Math.max(baseViewport.width * scale, baseViewport.height * scale);
        if (maxDim > OCR_MAX_DIMENSION) {
            scale *= OCR_MAX_DIMENSION / maxDim;
        }
        const viewport = page.getViewport({ scale });
        srcWidth = Math.round(viewport.width);
        srcHeight = Math.round(viewport.height);
        drawFn = async (ctx) => {
            ctx.save();
            ctx.translate(padding, padding);
            await page.render({ canvasContext: ctx, viewport }).promise;
            ctx.restore();
        };
    }

    const canvas = document.createElement('canvas');
    canvas.width = srcWidth + padding * 2;
    canvas.height = srcHeight + padding * 2;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await drawFn(ctx);
    return canvas;
}

// Multi-pass De-blurring, Column-Splitting & Adaptive OCR Pipeline
async function performOCR(page, imageSource = null, hintText = '') {
    const baseCanvas = await buildOcrSourceCanvas(page, imageSource);
    let lang = await resolveOcrLanguage(baseCanvas, hintText);
    const w = baseCanvas.width;
    const h = baseCanvas.height;
    const baseCtx = baseCanvas.getContext('2d', { willReadFrequently: true });
    const baseImageData = baseCtx.getImageData(0, 0, w, h);

    // Prepare base luminance grayscale & auto-invert if light text on dark background
    const rawGray = toLuminanceGray(baseImageData);
    autoInvertIfDarkBackground(rawGray);

    const windowRadius = Math.max(12, Math.round(Math.min(w, h) / 40));
    const quickBinary = applyBradleyThreshold(rawGray, w, h, windowRadius, 0.14);
    const regions = detectPageRegionsForOCR(quickBinary, w, h, state.layoutOverride);

    // In auto mode, verify that the initial language doesn't produce symbol-soup (e.g. 'eng' on Hindi/Arabic/CJK)
    if (state.ocrLanguage === 'auto' && !state.detectedAutoOcrLang) {
        const probeReg = regions.find(r => r.label === 'left-col') || regions[0];
        const probeH = Math.min(probeReg.h, Math.max(250, Math.round(probeReg.h * 0.45)));
        const probeCropped = cropGrayWithPadding(rawGray, w, h, probeReg.x, probeReg.y, probeReg.w, probeH, 16);
        const probeSharp = applyUnsharpMask(stretchContrast(probeCropped.gray), probeCropped.w, probeCropped.h, 1.6);
        const probeCanvas = grayToCanvas(probeSharp, probeCropped.w, probeCropped.h);

        const initialCheck = await runOCRWithCanvas(probeCanvas, lang, 'Auto-Check');
        if (shouldProbeOtherScripts(initialCheck.text, initialCheck.confidence)) {
            console.log(`[OCR Auto-Probe] '${lang}' produced low-quality/garbled text (${initialCheck.confidence.toFixed(1)}%). Probing other scripts...`);
            const probedLang = await probeBestOcrLanguage(probeCanvas, lang, initialCheck);
            if (probedLang && probedLang !== lang) {
                lang = probedLang;
                state.detectedAutoOcrLang = probedLang;
                console.log(`[OCR Auto-Probe] Switched OCR language to '${lang}'`);
            }
        } else if (initialCheck.confidence >= 78 && initialCheck.wordCount >= 5) {
            state.detectedAutoOcrLang = lang;
        }
    }

    if (regions.length === 1) {
        return recognizeGrayRegionWithFallback(rawGray, w, h, lang, quickBinary);
    }

    console.log(`[OCR Layout] Split page into ${regions.length} regions: ${regions.map(r => r.label).join(', ')}`);
    const regionTexts = [];
    for (const reg of regions) {
        const cropped = cropGrayWithPadding(rawGray, w, h, reg.x, reg.y, reg.w, reg.h, 16);
        const text = await recognizeGrayRegionWithFallback(cropped.gray, cropped.w, cropped.h, lang, null, reg.label);
        if (text && text.trim()) {
            regionTexts.push(text.trim());
        }
    }
    return regionTexts.join('\n\n');
}

function shouldProbeOtherScripts(text, confidence) {
    const compact = (text || '').replace(/\s+/g, '');
    if (compact.length < 8) return true;
    // If non-Latin Unicode letters are already present, no need to probe other scripts
    if (/[\u0900-\u0D7F\u0600-\u06FF\u0400-\u04FF\u4E00-\u9FFF\u3040-\u30FF\uAC00-\uD7AF\u0E00-\u0E7F\u0590-\u05FF\u0370-\u03FF]/.test(compact)) {
        return false;
    }
    if (confidence < 78) return true;

    const weirdSymbols = (compact.match(/[{}\[\]|\\<>~`^$=+*@#]/g) || []).length;
    if (weirdSymbols >= 3) return true;

    const words = (text || '').trim().split(/\s+/).filter(Boolean);
    if (words.length >= 8) {
        const shortWords = words.filter(w => w.length <= 2).length;
        if (shortWords / words.length > 0.35) return true;
    }
    return false;
}

function computeProbeScore(res) {
    const text = res.text || '';
    const compact = text.replace(/\s+/g, '');
    const nonLatinLetters = (compact.match(/[\u0900-\u0D7F\u0600-\u06FF\u0400-\u04FF\u4E00-\u9FFF\u3040-\u30FF\uAC00-\uD7AF\u0E00-\u0E7F\u0590-\u05FF\u0370-\u03FF]/g) || []).length;
    const weirdSymbols = (compact.match(/[{}\[\]|\\<>~`^$=+*@#]/g) || []).length;
    return res.score + (nonLatinLetters * 3.0) - (weirdSymbols * 15.0);
}

async function probeBestOcrLanguage(probeCanvas, initialLang, initialResult) {
    const probeCandidates = [
        'hin+eng', 'ara+eng', 'ben+eng', 'tam+eng',
        'tel+eng', 'rus+eng', 'chi_sim+eng', 'jpn+eng', 'kor+eng'
    ].filter(c => c !== initialLang);

    let best = {
        lang: initialLang,
        probeScore: computeProbeScore(initialResult),
        ...initialResult
    };

    for (const candidateLang of probeCandidates) {
        try {
            const res = await runOCRWithCanvas(probeCanvas, candidateLang, `Probe ${candidateLang}`);
            const compact = (res.text || '').replace(/\s+/g, '');
            const nonLatinLetters = (compact.match(/[\u0900-\u0D7F\u0600-\u06FF\u0400-\u04FF\u4E00-\u9FFF\u3040-\u30FF\uAC00-\uD7AF\u0E00-\u0E7F\u0590-\u05FF\u0370-\u03FF]/g) || []).length;
            const probeScore = computeProbeScore(res);
            if (probeScore > best.probeScore) {
                best = { lang: candidateLang, probeScore, ...res };
            }
            // Early stop as soon as we see genuine non-Latin script output with decent confidence
            if (nonLatinLetters >= 12 && res.confidence >= 55) {
                return candidateLang;
            }
        } catch (err) {
            console.warn(`[OCR Auto-Probe] Failed probing ${candidateLang}:`, err.message);
        }
    }
    return best.lang;
}

async function recognizeGrayRegionWithFallback(rawGray, w, h, lang, precomputedBinary = null, regionLabel = 'Page') {
    const candidates = [];

    // Pass 1: Contrast-Stretched + Unsharp Mask (De-blurred Grayscale)
    const pass1Gray = stretchContrast(rawGray);
    const pass1Sharpened = applyUnsharpMask(pass1Gray, w, h, 1.6);
    const pass1Canvas = grayToCanvas(pass1Sharpened, w, h);
    const pass1Result = await runOCRWithCanvas(pass1Canvas, lang, `${regionLabel} De-blurred Grayscale`);
    candidates.push(pass1Result);

    if (pass1Result.confidence >= OCR_CONFIDENCE_THRESHOLD && pass1Result.wordCount >= 5) {
        console.log(`OCR Early Exit (${pass1Result.method}): ${pass1Result.confidence.toFixed(1)}%`);
        return pass1Result.text;
    }

    // Pass 2: Sharpened + Bradley-Roth Adaptive Threshold (handles blur, shadows & uneven lighting)
    let pass2Binary;
    if (precomputedBinary) {
        pass2Binary = precomputedBinary;
    } else {
        const pass2Sharpened = applyUnsharpMask(rawGray, w, h, 2.0);
        const windowRadius = Math.max(12, Math.round(Math.min(w, h) / 40));
        pass2Binary = applyBradleyThreshold(pass2Sharpened, w, h, windowRadius, 0.14);
    }
    const pass2Canvas = grayToCanvas(pass2Binary, w, h);
    const pass2Result = await runOCRWithCanvas(pass2Canvas, lang, `${regionLabel} Adaptive Threshold`);
    candidates.push(pass2Result);

    if (pass2Result.confidence >= 84.0 && pass2Result.wordCount >= 5) {
        console.log(`OCR Early Exit (${pass2Result.method}): ${pass2Result.confidence.toFixed(1)}%`);
        return pass2Result.text;
    }

    // Pass 3: Strong De-blur + Otsu Binarization (for heavily blurred or low-contrast photos)
    const bestSoFar = selectBestOcrCandidate(candidates);
    if (bestSoFar.confidence < 75.0 || bestSoFar.wordCount < 3) {
        const stretched = stretchContrast(rawGray, 0.03, 0.97);
        const strongSharp = applyUnsharpMask(applyUnsharpMask(stretched, w, h, 1.5), w, h, 1.5);
        const pass3Binary = applyOtsuThreshold(strongSharp);
        const pass3Canvas = grayToCanvas(pass3Binary, w, h);
        const pass3Result = await runOCRWithCanvas(pass3Canvas, lang, `${regionLabel} Strong De-blur Otsu`);
        candidates.push(pass3Result);
    }

    const winner = selectBestOcrCandidate(candidates);
    console.log(`OCR Winner [${lang}]: ${winner.method} (${winner.confidence.toFixed(1)}% conf, ${winner.wordCount} words)`);
    return winner.text;
}

function detectPageRegionsForOCR(binaryGray, w, h, layoutOverride = 'auto') {
    if (layoutOverride === 'single' || w < 300 || h < 200) {
        return [{ x: 0, y: 0, w, h, label: 'full' }];
    }

    const yStart = Math.floor(h * 0.18);
    const yEnd = Math.floor(h * 0.95);
    const sampleH = Math.max(1, yEnd - yStart);

    // Count dark pixels per column in the main body band
    const colDark = new Uint32Array(w);
    let leftInk = 0;
    let rightInk = 0;
    const midX = Math.floor(w / 2);

    for (let y = yStart; y < yEnd; y++) {
        const row = y * w;
        for (let x = 0; x < w; x++) {
            if (binaryGray[row + x] === 0) {
                colDark[x]++;
                if (x < midX - 20) leftInk++;
                else if (x > midX + 20) rightInk++;
            }
        }
    }

    const halfArea = Math.max(1, (w * 0.45) * sampleH);
    const hasBothHalves = (leftInk / halfArea > 0.004) && (rightInk / halfArea > 0.004);
    if (!hasBothHalves && layoutOverride !== 'two') {
        return [{ x: 0, y: 0, w, h, label: 'full' }];
    }

    // Search center 36%-64% for a vertical gutter window (allowing a thin 1-4px divider rule)
    const searchLeft = Math.floor(w * 0.36);
    const searchRight = Math.floor(w * 0.64);
    const gutterWin = Math.max(10, Math.round(w * 0.012));
    const maxNoiseRows = Math.max(4, Math.floor(sampleH * 0.025));

    let bestGutterX = -1;
    let bestScore = Infinity;

    for (let x = searchLeft; x <= searchRight - gutterWin; x++) {
        let emptyCols = 0;
        let windowInk = 0;
        for (let dx = 0; dx < gutterWin; dx++) {
            const c = colDark[x + dx];
            windowInk += c;
            if (c <= maxNoiseRows) emptyCols++;
        }
        // Must have mostly empty columns (tolerates a 1-4px vertical rule inside the gutter)
        const isCleanGutter = emptyCols >= Math.max(6, gutterWin - 4);
        if ((isCleanGutter || layoutOverride === 'two') && windowInk < bestScore) {
            bestScore = windowInk;
            bestGutterX = x + Math.floor(gutterWin / 2);
        }
    }

    if (bestGutterX === -1) {
        return [{ x: 0, y: 0, w, h, label: 'full' }];
    }

    // Check top 35% of the page for full-width titles/headers spanning across bestGutterX
    const headerScanEnd = Math.floor(h * 0.35);
    const halfCheck = Math.max(10, Math.round(w * 0.01));
    const gLeft = Math.max(0, bestGutterX - halfCheck);
    const gRight = Math.min(w - 1, bestGutterX + halfCheck);
    let lastHeaderRow = -1;

    for (let y = 0; y < headerScanEnd; y++) {
        const row = y * w;
        let darkInGutter = 0;
        for (let x = gLeft; x <= gRight; x++) {
            if (binaryGray[row + x] === 0) darkInGutter++;
        }
        // > 6 dark pixels across the gutter band indicates text spanning across columns (not a thin rule)
        if (darkInGutter >= 6) {
            lastHeaderRow = y;
        }
    }

    // Snap splitY to a clean whitespace row just below lastHeaderRow
    let splitY = 0;
    if (lastHeaderRow > 20) {
        splitY = Math.min(h - 40, lastHeaderRow + 8);
        for (let y = lastHeaderRow + 1; y < Math.min(h - 40, lastHeaderRow + 30); y++) {
            const row = y * w;
            let rowInk = 0;
            for (let x = Math.floor(w * 0.1); x < Math.floor(w * 0.9); x++) {
                if (binaryGray[row + x] === 0) rowInk++;
            }
            if (rowInk <= 3) {
                splitY = y;
                break;
            }
        }
    }

    if (splitY > 25 && (h - splitY) > 80) {
        return [
            { x: 0, y: 0, w, h: splitY, label: 'header' },
            { x: 0, y: splitY, w: bestGutterX, h: h - splitY, label: 'left-col' },
            { x: bestGutterX, y: splitY, w: w - bestGutterX, h: h - splitY, label: 'right-col' }
        ];
    }

    return [
        { x: 0, y: 0, w: bestGutterX, h, label: 'left-col' },
        { x: bestGutterX, y: 0, w: w - bestGutterX, h, label: 'right-col' }
    ];
}

function cropGrayWithPadding(gray, srcW, srcH, rx, ry, rw, rh, padding = 16) {
    const outW = rw + padding * 2;
    const outH = rh + padding * 2;
    const out = new Uint8ClampedArray(outW * outH);
    out.fill(255);
    for (let y = 0; y < rh; y++) {
        const sy = ry + y;
        if (sy < 0 || sy >= srcH) continue;
        const srcRow = sy * srcW;
        const dstRow = (y + padding) * outW + padding;
        for (let x = 0; x < rw; x++) {
            const sx = rx + x;
            if (sx >= 0 && sx < srcW) {
                out[dstRow + x] = gray[srcRow + sx];
            }
        }
    }
    return { gray: out, w: outW, h: outH };
}

function selectBestOcrCandidate(candidates) {
    return candidates.reduce((best, cur) => (cur.score > best.score ? cur : best), candidates[0]);
}

async function runOCRWithCanvas(canvas, lang, methodName) {
    const worker = await getOcrWorker(lang);
    const result = await worker.recognize(canvas);
    let totalConfidence = 0;
    let confidenceCount = 0;

    if (result.data && result.data.words) {
        result.data.words.forEach(word => {
            if (word.confidence !== undefined && word.text && word.text.trim().length > 0) {
                totalConfidence += word.confidence;
                confidenceCount++;
            }
        });
    }

    // Filter out low-confidence illustration/drawing noise lines when line metadata is present
    let text = (result.data && result.data.text) ? result.data.text : '';
    if (result.data && Array.isArray(result.data.lines) && result.data.lines.length > 0) {
        const cleanLines = result.data.lines
            .filter(line => {
                const lt = (line.text || '').trim();
                if (!lt) return false;
                if (!/[\p{L}\p{N}]/u.test(lt)) return false;
                const letterCount = (lt.match(/[\p{L}]/gu) || []).length;
                const symbolCount = lt.replace(/[\p{L}\p{N}\s]/gu, '').length;
                if (line.confidence !== undefined && line.confidence < 30 && letterCount < 2) {
                    return false;
                }
                if (line.confidence !== undefined && line.confidence < 45 && symbolCount > letterCount) {
                    return false;
                }
                return true;
            })
            .map(line => line.text.trim());
        if (cleanLines.length > 0) {
            text = cleanLines.join('\n');
        }
    }

    const avgConfidence = confidenceCount > 0 ? (totalConfidence / confidenceCount) : 0;
    const validChars = text.replace(/\s+/g, '').length;
    // Score combines confidence with actual extracted text volume so 1-char noise can't win
    const score = avgConfidence * Math.log10(Math.max(10, validChars + 10));

    return {
        text,
        confidence: avgConfidence,
        wordCount: confidenceCount,
        score,
        method: methodName
    };
}

// --- Pure-JS Canvas Image Preprocessing Filters for Blurred / Unevenly Lit Photos ---

function toLuminanceGray(imageData) {
    const data = imageData.data;
    const len = imageData.width * imageData.height;
    const gray = new Uint8ClampedArray(len);
    for (let i = 0, p = 0; i < len; i++, p += 4) {
        gray[i] = Math.round(0.299 * data[p] + 0.587 * data[p + 1] + 0.114 * data[p + 2]);
    }
    return gray;
}

function autoInvertIfDarkBackground(gray) {
    let sum = 0;
    const step = Math.max(1, Math.floor(gray.length / 10000));
    let count = 0;
    for (let i = 0; i < gray.length; i += step) {
        sum += gray[i];
        count++;
    }
    const mean = sum / Math.max(1, count);
    if (mean < 105) {
        for (let i = 0; i < gray.length; i++) {
            gray[i] = 255 - gray[i];
        }
    }
    return gray;
}

function stretchContrast(gray, lowPct = 0.02, highPct = 0.98) {
    const hist = new Uint32Array(256);
    for (let i = 0; i < gray.length; i++) hist[gray[i]]++;

    const total = gray.length;
    const lowTarget = total * lowPct;
    const highTarget = total * highPct;

    let cum = 0;
    let minVal = 0;
    for (let v = 0; v < 256; v++) {
        cum += hist[v];
        if (cum >= lowTarget) { minVal = v; break; }
    }

    cum = 0;
    let maxVal = 255;
    for (let v = 255; v >= 0; v--) {
        cum += hist[v];
        if (total - cum <= highTarget) { maxVal = v; break; }
    }

    const out = new Uint8ClampedArray(gray.length);
    const range = maxVal - minVal;
    if (range <= 5) {
        out.set(gray);
        return out;
    }
    const scale = 255 / range;
    for (let i = 0; i < gray.length; i++) {
        const val = (gray[i] - minVal) * scale;
        out[i] = val < 0 ? 0 : (val > 255 ? 255 : val);
    }
    return out;
}

function gaussianBlur5x5(gray, w, h) {
    // Separable 5-tap [1, 4, 6, 4, 1] / 16 kernel
    const temp = new Float32Array(w * h);
    const out = new Uint8ClampedArray(w * h);

    for (let y = 0; y < h; y++) {
        const row = y * w;
        for (let x = 0; x < w; x++) {
            const x0 = x > 1 ? x - 2 : 0;
            const x1 = x > 0 ? x - 1 : 0;
            const x3 = x + 1 < w ? x + 1 : w - 1;
            const x4 = x + 2 < w ? x + 2 : w - 1;
            temp[row + x] = (
                gray[row + x0] +
                4 * gray[row + x1] +
                6 * gray[row + x] +
                4 * gray[row + x3] +
                gray[row + x4]
            ) * 0.0625;
        }
    }

    for (let y = 0; y < h; y++) {
        const y0 = (y > 1 ? y - 2 : 0) * w;
        const y1 = (y > 0 ? y - 1 : 0) * w;
        const y2 = y * w;
        const y3 = (y + 1 < h ? y + 1 : h - 1) * w;
        const y4 = (y + 2 < h ? y + 2 : h - 1) * w;
        for (let x = 0; x < w; x++) {
            out[y2 + x] = (
                temp[y0 + x] +
                4 * temp[y1 + x] +
                6 * temp[y2 + x] +
                4 * temp[y3 + x] +
                temp[y4 + x]
            ) * 0.0625;
        }
    }
    return out;
}

function applyUnsharpMask(gray, w, h, amount = 1.6) {
    const blurred = gaussianBlur5x5(gray, w, h);
    const out = new Uint8ClampedArray(gray.length);
    for (let i = 0; i < gray.length; i++) {
        const val = gray[i] + amount * (gray[i] - blurred[i]);
        out[i] = val < 0 ? 0 : (val > 255 ? 255 : val);
    }
    return out;
}

function applyBradleyThreshold(gray, w, h, radius = 15, t = 0.14) {
    const integral = new Float64Array(w * h);
    for (let y = 0; y < h; y++) {
        let rowSum = 0;
        const row = y * w;
        const prevRow = (y - 1) * w;
        for (let x = 0; x < w; x++) {
            rowSum += gray[row + x];
            integral[row + x] = y === 0 ? rowSum : integral[prevRow + x] + rowSum;
        }
    }

    const out = new Uint8ClampedArray(w * h);
    const factor = 1.0 - t;
    for (let y = 0; y < h; y++) {
        const y1 = Math.max(0, y - radius);
        const y2 = Math.min(h - 1, y + radius);
        const row = y * w;
        for (let x = 0; x < w; x++) {
            const x1 = Math.max(0, x - radius);
            const x2 = Math.min(w - 1, x + radius);
            const count = (x2 - x1 + 1) * (y2 - y1 + 1);

            let sum = integral[y2 * w + x2];
            if (x1 > 0) sum -= integral[y2 * w + (x1 - 1)];
            if (y1 > 0) sum -= integral[(y1 - 1) * w + x2];
            if (x1 > 0 && y1 > 0) sum += integral[(y1 - 1) * w + (x1 - 1)];

            out[row + x] = (gray[row + x] * count) < (sum * factor) ? 0 : 255;
        }
    }
    return out;
}

function applyOtsuThreshold(gray) {
    const hist = new Uint32Array(256);
    for (let i = 0; i < gray.length; i++) hist[gray[i]]++;

    const total = gray.length;
    let sum = 0;
    for (let i = 0; i < 256; i++) sum += i * hist[i];

    let sumB = 0;
    let wB = 0;
    let maxVar = 0;
    let threshold = 128;

    for (let t = 0; t < 256; t++) {
        wB += hist[t];
        if (wB === 0) continue;
        const wF = total - wB;
        if (wF === 0) break;
        sumB += t * hist[t];
        const mB = sumB / wB;
        const mF = (sum - sumB) / wF;
        const varBetween = wB * wF * (mB - mF) * (mB - mF);
        if (varBetween > maxVar) {
            maxVar = varBetween;
            threshold = t;
        }
    }

    const out = new Uint8ClampedArray(gray.length);
    for (let i = 0; i < gray.length; i++) {
        out[i] = gray[i] <= threshold ? 0 : 255;
    }
    return out;
}

function grayToCanvas(gray, w, h) {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    const imgData = ctx.createImageData(w, h);
    const data = imgData.data;
    for (let i = 0, p = 0; i < gray.length; i++, p += 4) {
        const v = gray[i];
        data[p] = data[p + 1] = data[p + 2] = v;
        data[p + 3] = 255;
    }
    ctx.putImageData(imgData, 0, 0);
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

    // Voice selection setup: match detected language if different from selected voice
    const langPrefix = lang.split('-')[0].toLowerCase();
    if (state.selectedVoice && state.selectedVoice.lang.toLowerCase().startsWith(langPrefix)) {
        utterance.voice = state.selectedVoice;
    } else {
        const matchedVoice = state.voices.find(v => v.lang.toLowerCase().startsWith(langPrefix));
        utterance.voice = matchedVoice || state.selectedVoice;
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
            state.ocrLanguage = s.ocrLanguage || 'auto';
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
    if (elements.ocrLangSelect) elements.ocrLangSelect.value = state.ocrLanguage;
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
        ocrLanguage: state.ocrLanguage,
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
    state.ocrLanguage = 'auto';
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

// Double column text processing logic (handles full-width headers + split columns)
function extractTwoColumnText(textContent) {
    const items = textContent.items;
    if (items.length === 0) return "";

    const xs = items.map(item => item.transform[4]);
    const ends = items.map(item => item.transform[4] + (item.width || 0));
    const min = Math.min(...xs);
    const max = Math.max(...ends);
    const middle = (min + max) / 2;

    // Group items by y-band to detect full-width rows (e.g. centered titles) vs split-column rows
    const rowsMap = new Map();
    items.forEach(item => {
        if (!item.str || !item.str.trim()) return;
        const y = Math.round(item.transform[5] / 4) * 4;
        if (!rowsMap.has(y)) rowsMap.set(y, []);
        rowsMap.get(y).push(item);
    });

    const sortedYs = Array.from(rowsMap.keys()).sort((a, b) => b - a);
    const segments = [];
    let leftCol = [];
    let rightCol = [];

    const flushColumns = () => {
        if (leftCol.length > 0 || rightCol.length > 0) {
            const leftText = rebuildTextLines({ items: leftCol });
            const rightText = rebuildTextLines({ items: rightCol });
            const combined = [leftText.trim(), rightText.trim()].filter(Boolean).join("\n\n");
            if (combined) segments.push(combined);
            leftCol = [];
            rightCol = [];
        }
    };

    for (const y of sortedYs) {
        const rowItems = rowsMap.get(y).sort((a, b) => a.transform[4] - b.transform[4]);
        // Check if any single item spans across the middle gutter, or if centered text sits across middle
        const spansMiddle = rowItems.some(it => {
            const start = it.transform[4];
            const end = start + (it.width || 0);
            return start < middle - 8 && end > middle + 8;
        });

        if (spansMiddle) {
            flushColumns();
            segments.push(rebuildTextLines({ items: rowItems }).trim());
        } else {
            rowItems.forEach(it => {
                if (it.transform[4] < middle) leftCol.push(it);
                else rightCol.push(it);
            });
        }
    }
    flushColumns();

    return segments.filter(Boolean).join("\n\n");
}

// Single column smart layout text extraction
function extractSmartLayoutText(textContent) {
    const items = textContent.items;
    const rows = {};
    
    items.forEach(item => {
        const x = item.transform[4];
        const y = Math.round(item.transform[5] / 3) * 3;
        const fontSize = Math.abs(item.transform[0]) || Math.abs(item.transform[3]) || 12;
        const width = item.width || 0;
        
        if (!rows[y]) rows[y] = [];
        rows[y].push({ text: item.str, x, width, fontSize });
    });
    
    const sortedY = Object.keys(rows).map(Number).sort((a, b) => b - a);
    let finalText = "";
    
    sortedY.forEach(y => {
        const row = rows[y];
        row.sort((a, b) => a.x - b.x);
        let line = "";
        let prevEnd = null;
        for (const r of row) {
            if (!r.text) continue;
            if (prevEnd !== null) {
                const gap = r.x - prevEnd;
                const spaceThreshold = Math.max(1.5, r.fontSize * 0.18);
                if (gap > spaceThreshold && !line.endsWith(' ') && !r.text.startsWith(' ')) {
                    line += ' ';
                }
            }
            line += r.text;
            prevEnd = r.x + r.width;
        }
        
        if (line.trim().length < 40) {
            finalText += line + "\n\n";
        } else {
            finalText += line + "\n";
        }
    });
    
    return finalText;
}

// Rebuild line strings by sorting items coordinates
function rebuildTextLines(textContent) {
    const items = [...textContent.items].sort((a, b) => {
        const yDiff = b.transform[5] - a.transform[5];
        if (Math.abs(yDiff) > 5) return yDiff;
        return a.transform[4] - b.transform[4];
    });
    
    let text = "";
    let previousY = null;
    let prevEnd = null;
    
    items.forEach(item => {
        if (!item.str) return;
        const x = item.transform[4];
        const y = item.transform[5];
        const fontSize = Math.abs(item.transform[0]) || Math.abs(item.transform[3]) || 12;
        const width = item.width || 0;

        if (previousY !== null && Math.abs(y - previousY) > 5) {
            text += "\n";
            prevEnd = null;
        } else if (prevEnd !== null) {
            const gap = x - prevEnd;
            const spaceThreshold = Math.max(1.5, fontSize * 0.18);
            if (gap > spaceThreshold && !text.endsWith(' ') && !item.str.startsWith(' ')) {
                text += " ";
            }
        }
        text += item.str;
        previousY = y;
        prevEnd = x + width;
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

// Sentence splitting supporting Latin, Indic, Arabic, CJK, and paragraph breaks
function splitIntoSentences(text) {
    if (!text || !text.trim()) return [];
    const normalized = text.replace(/\r\n/g, '\n');
    const paragraphs = normalized.split(/\n{2,}/).map(p => p.trim()).filter(Boolean);
    const sentences = [];
    const sentenceRegex = /([.!?।॥؟۔]+[\s\n]+|[。！？]+[\s\n]*)/g;

    for (const para of paragraphs) {
        const parts = para.split(sentenceRegex);
        for (let i = 0; i < parts.length; i += 2) {
            const body = (parts[i] || '').trim();
            const punct = (parts[i + 1] || '').trim();
            const combined = (body + punct).trim();
            if (combined.length > 0) {
                sentences.push(combined);
            }
        }
    }
    return sentences;
}

// Text cleaners & multi-script detection
function looksCorrupted(text) {
    if (!text || !text.trim()) return false;
    const compact = text.replace(/\s+/g, '');
    if (compact.length === 0) return false;

    // Unicode replacement chars or ASCII control chars (excluding tab/newline) indicate broken font encoding
    const replacementCount = (compact.match(/[\uFFFD\u0000-\u0008\u000E-\u001F]/g) || []).length;
    if (replacementCount > compact.length * 0.02) return true;

    // Private-use area glyphs (broken custom symbol font mappings)
    const puaCount = (compact.match(/[\uE000-\uF8FF]/g) || []).length;
    if (puaCount > compact.length * 0.05) return true;

    // Check if text has almost no valid Unicode letters/digits despite having many characters
    const validLetterCount = (compact.match(/[\p{L}\p{N}]/gu) || []).length;
    if (compact.length >= 25 && validLetterCount < compact.length * 0.35) return true;

    return false;
}

function detectLanguage(text) {
    if (!text) return "en-US";
    if (/[\u0900-\u097F]/.test(text)) return "hi-IN"; // Devanagari (Hindi/Marathi/Nepali)
    if (/[\u0600-\u06FF\u0750-\u077F]/.test(text)) return "ar-SA"; // Arabic/Persian/Urdu
    if (/[\u0980-\u09FF]/.test(text)) return "bn-IN"; // Bengali
    if (/[\u0B80-\u0BFF]/.test(text)) return "ta-IN"; // Tamil
    if (/[\u0C00-\u0C7F]/.test(text)) return "te-IN"; // Telugu
    if (/[\u0A80-\u0AFF]/.test(text)) return "gu-IN"; // Gujarati
    if (/[\u0C80-\u0CFF]/.test(text)) return "kn-IN"; // Kannada
    if (/[\u0D00-\u0D7F]/.test(text)) return "ml-IN"; // Malayalam
    if (/[\u0A00-\u0A7F]/.test(text)) return "pa-IN"; // Gurmukhi (Punjabi)
    if (/[\u3040-\u309F\u30A0-\u30FF]/.test(text)) return "ja-JP"; // Japanese Hiragana/Katakana
    if (/[\uAC00-\uD7AF\u1100-\u11FF]/.test(text)) return "ko-KR"; // Korean Hangul
    if (/[\u4E00-\u9FFF]/.test(text)) return "zh-CN"; // Chinese Han
    if (/[\u0400-\u04FF]/.test(text)) return "ru-RU"; // Cyrillic
    if (/[\u0370-\u03FF]/.test(text)) return "el-GR"; // Greek
    if (/[\u0E00-\u0E7F]/.test(text)) return "th-TH"; // Thai
    if (/[\u0590-\u05FF]/.test(text)) return "he-IL"; // Hebrew
    if (/[ăâđêôơưĂÂĐÊÔƠƯ]/.test(text)) return "vi-VN"; // Vietnamese
    if (/[äöüßÄÖÜ]/.test(text)) return "de-DE"; // German
    if (/[éèêëàâçîïôûùüÿœæÉÈÊËÀÂÇÎÏÔÛÙÜŸŒÆ]/.test(text)) return "fr-FR"; // French
    if (/[ñ¿¡áéíóúüÑÁÉÍÓÚÜ]/.test(text)) return "es-ES"; // Spanish
    if (/[ãõçáéíóúâêôÃÕÇÁÉÍÓÚÂÊÔ]/.test(text)) return "pt-PT"; // Portuguese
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

function normalizeOcrText(text) {
    return text
        .replace(/\u0000/g, "")
        .replace(/[\u200B-\u200D\uFEFF]/g, "")
        .replace(/\r\n/g, "\n")
        .replace(/[ \t]+/g, " ")
        .replace(/\n{3,}/g, "\n\n")
        .trim();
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
            if (!cleaned) return false;
            // Keep any line that contains at least one Unicode letter or digit
            return /[\p{L}\p{N}]/u.test(cleaned);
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
