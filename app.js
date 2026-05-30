// AudioLeaf Application
// Main application logic for PDF to audiobook conversion

// Global State
const state = {
    renderTask: null,
    pdf: null,
    currentPage: 1,
    totalPages: 0,
    scale: 1.0,
    extractedText: [],
    sentences: [],
    currentSentenceIndex: 0,
    isPlaying: false,
    isPaused: false,
    speechSynthesis: window.speechSynthesis,
    currentUtterance: null,
    selectedVoice: null,
    speechRate: 1.0,
    voices: []
};

// DOM Elements
const elements = {
    uploadArea: document.getElementById('uploadArea'),
    uploadButton: document.getElementById('uploadButton'),
    fileInput: document.getElementById('fileInput'),
    errorMessage: document.getElementById('errorMessage'),
    reader: document.getElementById('reader'),
    pdfCanvas: document.getElementById('pdfCanvas'),
    prevPage: document.getElementById('prevPage'),
    nextPage: document.getElementById('nextPage'),
    pageIndicator: document.getElementById('pageIndicator'),
    zoomIn: document.getElementById('zoomIn'),
    zoomOut: document.getElementById('zoomOut'),
    zoomLevel: document.getElementById('zoomLevel'),
    playButton: document.getElementById('playButton'),
    pauseButton: document.getElementById('pauseButton'),
    stopButton: document.getElementById('stopButton'),
    voiceSelect: document.getElementById('voiceSelect'),
    speedSlider: document.getElementById('speedSlider'),
    speedValue: document.getElementById('speedValue'),
    progressText: document.getElementById('progressText'),
    progressPercentage: document.getElementById('progressPercentage'),
    progressFill: document.getElementById('progressFill'),
    textContent: document.getElementById('textContent')
};

// Initialize Application
function init() {

    restoreProgress();

    setupEventListeners();

    loadVoices();

    setupVoiceChangeListener();

}

// Setup Event Listeners
function setupEventListeners() {
    // Upload functionality
    elements.uploadButton.addEventListener('click', () => elements.fileInput.click());
    elements.fileInput.addEventListener('change', handleFileSelect);
    
    // Drag and drop
    elements.uploadArea.addEventListener('dragover', handleDragOver);
    elements.uploadArea.addEventListener('dragleave', handleDragLeave);
    elements.uploadArea.addEventListener('drop', handleDrop);
    
    // PDF navigation
    elements.prevPage.addEventListener('click', goToPreviousPage);
    elements.nextPage.addEventListener('click', goToNextPage);
    
    // Zoom controls
    elements.zoomIn.addEventListener('click', zoomIn);
    elements.zoomOut.addEventListener('click', zoomOut);
    
    // Audio controls
    elements.playButton.addEventListener('click', playAudio);
    elements.pauseButton.addEventListener('click', pauseAudio);
    elements.stopButton.addEventListener('click', stopAudio);
    
    // Speed control
    elements.speedSlider.addEventListener('input', handleSpeedChange);
    
    // Voice loading
    if (speechSynthesis.onvoiceschanged !== undefined) {
        speechSynthesis.onvoiceschanged = loadVoices;
    }
}

// File Handling
function handleFileSelect(event) {
    const file = event.target.files[0];
    if (file) {
        processFile(file);
    }
}

function handleDragOver(event) {
    event.preventDefault();
    elements.uploadArea.classList.add('drag-over');
}

function handleDragLeave(event) {
    event.preventDefault();
    elements.uploadArea.classList.remove('drag-over');
}

function handleDrop(event) {
    event.preventDefault();
    elements.uploadArea.classList.remove('drag-over');
    
    const file = event.dataTransfer.files[0];
    if (file) {
        processFile(file);
    }
}

function processFile(file) {
    // Validate file type
    if (file.type !== 'application/pdf') {
        showError('Please upload a PDF file.');
        return;
    }
    
    // Validate file size (max 50MB)
    if (file.size > 50 * 1024 * 1024) {
        showError('File size exceeds 50MB limit.');
        return;
    }
    
    hideError();
    loadPDF(file);
}

async function performOCR(page) {

    const viewport = page.getViewport({ scale: 2 });

    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d");

    canvas.width = viewport.width;
    canvas.height = viewport.height;

    await page.render({
        canvasContext: context,
        viewport: viewport
    }).promise;

    const result = await Tesseract.recognize(
        canvas,
        "eng+hin"
    );

    return result.data.text;
}

function looksCorrupted(text) {

    const weirdMatches =
        text.match(/[ÁÂÃÄÅÆÇÈÉÊËÌÍÎÏÐÑÒÓÔÕÖ×ØÙÚÛÜÝÞß∑§]/g);

    const weirdCount =
        weirdMatches ? weirdMatches.length : 0;

    return weirdCount > text.length * 0.05;
}

function detectLanguage(text) {

    if (/[\u0900-\u097F]/.test(text))
        return "hi-IN";

    if (/[\u3040-\u30FF\u4E00-\u9FFF]/.test(text))
        return "ja-JP";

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

function fixPronunciation(
    text
) {

    return text

        .replace(
            /TCP\/IP/g,
            "T C P I P"
        )

        .replace(
            /DBMS/g,
            "D B M S"
        )

        .replace(
            /CPU/g,
            "C P U"
        )

        .replace(
            /\bOS\b/g,
            "Operating System"
        )

        .replace(
            /RAM/g,
            "R A M"
        )

        .replace(
            /ROM/g,
            "R O M"
        );

}

function looksLikeTable(text) {

    const numberCount =
        (text.match(/\d+/g) || []).length;

    return numberCount > 5;
}

function removePageNumbers(text) {

    return text
        .split("\n")
        .filter(line => {

            return !/^\d+(\.\d+)?$/.test(
    line.trim()
);

        })
        .join("\n");
}

function removeCommonHeadersAndFooters(pages) {

    const counts = {};

    pages.forEach(page => {

        const lines = page
            .split("\n")
            .map(l => l.trim())
            .filter(Boolean);

        lines.forEach(line => {

            counts[line] =
                (counts[line] || 0) + 1;
        });
    });

    return pages.map(page => {

        const lines = page
            .split("\n")
            .map(l => l.trim())
            .filter(Boolean);

        return lines
            .filter(line => counts[line] < 3)
            .join("\n");

    });
}

function detectTwoColumnLayout(
    textContent
) {

    if (
        !textContent.items ||
        textContent.items.length < 30
    ) {
        return false;
    }

    const xs =
        textContent.items.map(
            item => item.transform[4]
        );

    const min =
        Math.min(...xs);

    const max =
        Math.max(...xs);

    const middle =
        (min + max) / 2;

    const left =
    xs.filter(x => x < middle).length;

const right =
    xs.filter(x => x >= middle).length;

const ratio =
    Math.min(left, right) /
    Math.max(left, right);

return (
    left > 50 &&
    right > 50 &&
    ratio > 0.6
);
}

function extractSmartLayoutText(textContent) {

    const items = textContent.items;

    const rows = {};

    items.forEach(item => {

        const x = item.transform[4];
        const y = Math.round(item.transform[5] / 3) * 3;

        if (!rows[y]) {
            rows[y] = [];
        }

        rows[y].push({
            text: item.str,
            x
        });

    });

    const sortedRows =
        Object.keys(rows)
        .map(Number)
        .sort((a, b) => b - a);

    let finalText = "";

    sortedRows.forEach(y => {

        const row = rows[y];

        row.sort((a, b) => a.x - b.x);

        const line =
    row.map(r => r.text).join("");

        if (line.length < 40) {

    finalText += line + "\n\n";

} else {

    finalText += line + "\n";

}
    });

    return finalText;
}

function rowHasTwoColumns(row) {

    if (row.length < 2)
        return false;

    const xs =
        row.map(r => r.x);

    const min =
        Math.min(...xs);

    const max =
        Math.max(...xs);

    return (
        max - min > 250
    );
}

function removeDuplicateLines(text) {

    const lines = text
        .split("\n")
        .map(line => line.trim());

    const cleaned = [];

    for (let i = 0; i < lines.length; i++) {

        const current = lines[i];

        if (
            i > 0 &&
            current &&
            current === lines[i - 1]
        ) {
            continue;
        }

        cleaned.push(current);
    }

    return cleaned.join("\n");
}

function removeBookHeaders(text) {

    return text
        .split("\n")
        .filter(line => {

            return !/^\d+\.\d+\s+[A-Za-z]/.test(
                line.trim()
            );

        })
        .join("\n");
}

function rebuildTextLines(textContent) {

    const items =
        textContent.items
            .sort((a, b) => {

                const yDiff =
                    b.transform[5] -
                    a.transform[5];

                if (
                    Math.abs(yDiff) > 5
                ) {
                    return yDiff;
                }

                return (
                    a.transform[4] -
                    b.transform[4]
                );

            });

    let text = "";
    let previousY = null;

    items.forEach(item => {

        const y =
            item.transform[5];

        if (
            previousY !== null &&
            Math.abs(
                y - previousY
            ) > 5
        ) {
            text += "\n";
        }

        text += item.str + " ";

        previousY = y;

    });

    return text;
}

function removeGarbageLines(text) {

    return text
        .split("\n")
        .filter(line => {

            const cleaned =
                line.trim();

            if (
                cleaned.length < 3
            ) {
                return false;
            }

            if (
                /^[A-Z\s]{5,}$/
                .test(cleaned)
            ) {
                return false;
            }

            return true;

        })
        .join("\n");
}

function likelyContainsDiagram(
    textContent
) {

    return (
        textContent.items.length < 10
    );
}

// PDF Loading and Processing
async function loadPDF(file) {
    try {
        const arrayBuffer = await file.arrayBuffer();
        const loadingTask = pdfjsLib.getDocument(arrayBuffer);
        state.pdf = await loadingTask.promise;
        state.totalPages = state.pdf.numPages;
        if (!state.currentPage)
{
    state.currentPage = 1;
}
        
        // Extract text from all pages
        await extractAllText();
        
        // Show reader interface
        elements.reader.classList.remove('hidden');
        
        // Render first page
        renderPage(state.currentPage);
        
        // Update page indicator
        updatePageIndicator();
        
        // Display extracted text
        displayExtractedText();
        
        // Update progress
        updateProgress();
        
    } catch (error) {
        console.error('Error loading PDF:', error);
        showError('Unable to read text from this PDF. OCR support will be added in a future version.');
    }
}

async function extractAllText() {
    state.extractedText = [];
    state.sentences = [];
    
    for (let i = 1; i <= state.totalPages; i++) {
        try {
            const page = await state.pdf.getPage(i);

const textContent = await page.getTextContent();

if (
    likelyContainsDiagram(
        textContent
    )
) {

    console.warn(
        `Page ${i}: Diagram or image-heavy page detected`
    );
}

if (
    detectTwoColumnLayout(
        textContent
    )
) {

    console.warn(
        `Page ${i}: Two-column layout detected`
    );
}

let pageText =
    extractSmartLayoutText(
        textContent
    );

pageText =
    removePageNumbers(
        pageText
    );

    pageText =
    removeDuplicateLines(
        pageText
    );

    pageText =
    removeBookHeaders(
        pageText
    );

    pageText =
    removeGarbageLines(
        pageText
    );

    pageText = pageText.replace(
    /\[\d+\]/g,
    ""
);

pageText = pageText.replace(
    /\(\d+\)/g,
    ""
);

// SCANNED PDF DETECTION

if (
    !pageText.trim() ||
    pageText.length < 20
) {

    console.log(
        `Page ${i}: OCR fallback...`
    );

    pageText =
        await performOCR(page);
}


// BROKEN HINDI DETECTION

if (looksCorrupted(pageText)) {

    console.log(
        `Page ${i}: Broken encoding detected. Running OCR...`
    );

    pageText = await performOCR(page);
}

state.extractedText.push(pageText);
            
            // Split into sentences
            const sentences = splitIntoSentences(pageText);
            state.sentences.push(...sentences);
        } catch (error) {
            console.error(`Error extracting text from page ${i}:`, error);
            state.extractedText.push('');
        }
    }

    state.extractedText =
    removeCommonHeadersAndFooters(
        state.extractedText
    );
    
    // Check if any text was extracted
    const totalText = state.extractedText.join(' ').trim();
    if (totalText.length === 0) {
        throw new Error('No text extracted from PDF');
    }
}

function splitIntoSentences(text) {
    // Split text into sentences using regex
    const sentenceRegex = /[.!?]+[\s\n]+/g;
    const sentences = text.split(sentenceRegex).filter(s => s.trim().length > 0);
    
    // Add the punctuation back
    const matches = text.match(sentenceRegex) || [];
    return sentences.map((sentence, index) => {
        const punctuation = matches[index] || '';
        return (sentence.trim() + punctuation).trim();
    });
}

// PDF Rendering
async function renderPage(pageNumber) {
    if (!state.pdf) return;
    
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
        
        if (state.renderTask) {

    try {

        state.renderTask.cancel();

    } catch (e) {}

}

state.renderTask =
    page.render(renderContext);

await state.renderTask.promise;

state.renderTask = null;
        
    } catch (error) {
        console.error('Error rendering page:', error);
    }
}

// PDF Navigation
function goToPreviousPage() {
    if (state.currentPage > 1) {
        state.currentPage--;
        renderPage(state.currentPage);
        updatePageIndicator();
        updateProgress();
    }
}

function goToNextPage() {
    if (state.currentPage < state.totalPages) {
        state.currentPage++;
        renderPage(state.currentPage);
        updatePageIndicator();
        updateProgress();
    }
}

function updatePageIndicator() {
    elements.pageIndicator.textContent = `Page ${state.currentPage} of ${state.totalPages}`;
}

// Zoom Controls
function zoomIn() {
    if (state.scale < 3.0) {
        state.scale += 0.25;
        renderPage(state.currentPage);
        updateZoomLevel();
    }
}

function zoomOut() {
    if (state.scale > 0.5) {
        state.scale -= 0.25;
        renderPage(state.currentPage);
        updateZoomLevel();
    }
}

function updateZoomLevel() {
    elements.zoomLevel.textContent = `${Math.round(state.scale * 100)}%`;
}

// Text Display
function displayExtractedText() {
    elements.textContent.innerHTML = '';
    
    state.sentences.forEach((sentence, index) => {
        const sentenceElement = document.createElement('span');
        sentenceElement.className = 'sentence';
        sentenceElement.dataset.index = index;
        sentenceElement.textContent = sentence + ' ';
        elements.textContent.appendChild(sentenceElement);
    });
}

// Voice Management
function loadVoices() {
    state.voices = speechSynthesis.getVoices();

    const preferredVoice =
    state.voices.find(v =>

        v.name.includes("Google") ||

        v.name.includes("Microsoft")

    );

if (
    preferredVoice
) {

    state.selectedVoice =
        preferredVoice;
}
    
    if (state.voices.length === 0) {
        elements.voiceSelect.innerHTML = '<option value="">No voices available</option>';
        return;
    }
    
    elements.voiceSelect.innerHTML = '';
    
    // Sort voices by language and name
    state.voices.sort((a, b) => {
        const langA = a.lang.toUpperCase();
        const langB = b.lang.toUpperCase();
        if (langA < langB) return -1;
        if (langA > langB) return 1;
        return a.name.localeCompare(b.name);
    });
    
    // Add voices to dropdown
    state.voices.forEach((voice, index) => {
        const option = document.createElement('option');
        option.value = index;
        option.textContent = `${voice.name} (${voice.lang})`;
        if (voice.default) {
            option.textContent += ' - Default';
            state.selectedVoice = voice;
        }
        elements.voiceSelect.appendChild(option);
    });
    
    // Select first voice if none selected
    if (!state.selectedVoice && state.voices.length > 0) {
        state.selectedVoice = state.voices[0];
        elements.voiceSelect.value = 0;
    }
}

function setupVoiceChangeListener() {
    elements.voiceSelect.addEventListener('change', (event) => {
        const voiceIndex = parseInt(event.target.value);
        if (voiceIndex >= 0 && voiceIndex < state.voices.length) {
            state.selectedVoice = state.voices[voiceIndex];
        }
    });
}

// Speed Control
function handleSpeedChange(event) {
    state.speechRate = parseFloat(event.target.value);
    elements.speedValue.textContent = `${state.speechRate}x`;
    
    // Update rate if currently playing
    if (state.isPlaying && state.currentUtterance) {
        state.currentUtterance.rate = state.speechRate;
    }
}

function saveProgress() {

    localStorage.setItem(
        "audioleaf_page",
        state.currentPage
    );

    localStorage.setItem(
        "audioleaf_sentence",
        state.currentSentenceIndex
    );

}

function restoreProgress() {

    state.currentPage =
        parseInt(
            localStorage.getItem(
                "audioleaf_page"
            )
        ) || 1;

    state.currentSentenceIndex =
        parseInt(
            localStorage.getItem(
                "audioleaf_sentence"
            )
        ) || 0;

}

// Audio Playback
function playAudio() {
    if (state.sentences.length === 0) {
        showError('No text to read. Please upload a PDF first.');
        return;
    }
    
    if (state.isPaused) {
        resumeAudio();
        return;
    }
    
    if (state.isPlaying) {
        return;
    }
    
    state.isPlaying = true;
    state.isPaused = false;
    
    // Start from current sentence
    speakSentence(state.currentSentenceIndex);
}

function speakSentence(index) {
    if (index >= state.sentences.length) {
        stopAudio();
        return;
    }
    
    state.currentSentenceIndex = index;
    saveProgress();
    highlightSentence(index);
    
    // Highlight current sentence
    let sentence;

if (
    looksLikeTable(
        state.sentences[index]
    )
) {

    sentence =
        "Table detected. Skipping table.";

} else {

    sentence =
    fixPronunciation(
        simplifyEquation(
            state.sentences[index]
        )
    );
}

const utterance =
    new SpeechSynthesisUtterance(
        sentence
    );

const lang =
    detectLanguage(
        sentence
    );

    if (lang === "hi-IN") {

    const hindiVoice =
        state.voices.find(
            v => v.lang.startsWith("hi")
        );

    if (hindiVoice) {
        utterance.voice =
            hindiVoice;
    }

} else {

    utterance.voice =
        state.selectedVoice;
}

utterance.lang = lang;

if (lang === "hi-IN") {

    const hindiVoice =
        state.voices.find(
            v => v.lang === "hi-IN"
        );

    if (hindiVoice) {

        utterance.voice =
            hindiVoice;
    }
}

if (matchingVoice) {

    utterance.voice =
        matchingVoice;

    console.log(
        "Using matching voice:",
        matchingVoice.name
    );

} else {

    utterance.voice =
        state.selectedVoice;

    console.log(
        "Fallback voice:",
        state.selectedVoice?.name
    );
}
utterance.rate = state.speechRate;
utterance.pitch = 1.0;

    // Handle events
    utterance.onend = () => {
        if (state.isPlaying && !state.isPaused) {
            speakSentence(index + 1);
        }
    };
    
    utterance.onerror = (event) => {
        console.error('Speech synthesis error:', event.error);
        if (event.error !== 'interrupted' && event.error !== 'canceled') {
            showError('Error during speech synthesis. Please try again.');
            stopAudio();
        }
    };
    
    state.currentUtterance = utterance;
    console.log(
    "Speaking:",
    sentence
);

console.log(
    "Language:",
    lang
);

console.log(
    "Voice:",
    utterance.voice?.name
);

console.log(
    "Sentence length:",
    sentence.length
);

utterance.onstart = () => {

    console.log(
        "Speech started"
    );

};
    speechSynthesis.speak(utterance);
}

function pauseAudio() {
    if (state.isPlaying && !state.isPaused) {
        speechSynthesis.pause();
        state.isPaused = true;
    }
}

function resumeAudio() {
    if (state.isPlaying && state.isPaused) {
        speechSynthesis.resume();
        state.isPaused = false;
    }
}

function stopAudio() {
    speechSynthesis.cancel();
    state.isPlaying = false;
    state.isPaused = false;
    state.currentUtterance = null;
    
    // Remove all highlights
    removeHighlights();
    
    // Reset to beginning
    state.currentSentenceIndex = 0;
}

// Sentence Highlighting
function highlightSentence(index) {
    // Remove previous highlights
    removeHighlights();
    
    // Add highlight to current sentence
    const sentenceElements = elements.textContent.querySelectorAll('.sentence');
    if (sentenceElements[index]) {
        sentenceElements[index].classList.add('active');
        
        // Scroll to sentence
        sentenceElements[index].scrollIntoView({
            behavior: 'smooth',
            block: 'center'
        });
    }
}

function removeHighlights() {
    const activeElements = elements.textContent.querySelectorAll('.sentence.active');
    activeElements.forEach(element => {
        element.classList.remove('active');
    });
}

// Progress Tracking
function updateProgress() {
    if (state.totalPages === 0) return;
    
    const percentage = Math.round((state.currentPage / state.totalPages) * 100);
    
    elements.progressText.textContent = `Page ${state.currentPage} of ${state.totalPages}`;
    elements.progressPercentage.textContent = `${percentage}% completed`;
    elements.progressFill.style.width = `${percentage}%`;
}

// Error Handling
function showError(message) {
    elements.errorMessage.textContent = message;
    elements.errorMessage.classList.remove('hidden');
}

function hideError() {
    elements.errorMessage.classList.add('hidden');
}

// Initialize on DOM load
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
} else {
    init();
}
