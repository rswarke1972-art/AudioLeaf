# AudioLeaf

Turn your PDFs into audiobooks. Listen to knowledge instead of reading.

## Version 1 MVP

AudioLeaf is a browser-based tool that transforms text-based PDF documents into audiobooks. Everything runs locally in your browser - no uploads to external servers required.

## Features

- **PDF Upload**: Drag and drop or click to upload text-based PDFs
- **PDF Viewer**: View PDF pages with zoom and navigation controls
- **Text-to-Speech**: Listen to your PDFs using the Web Speech API
- **Voice Selection**: Choose from available browser voices
- **Speed Control**: Adjust reading speed from 0.5x to 2x
- **Reading Progress**: Track your progress through the document
- **Text Display**: View extracted text alongside the PDF
- **Sentence Highlighting**: See the current sentence being read
- **Responsive Design**: Works on desktop, tablet, and mobile devices

## Tech Stack

- HTML5
- CSS3 (Modern, responsive design)
- Vanilla JavaScript
- PDF.js (PDF processing and rendering)
- Web Speech API (Text-to-speech)

## Requirements

- A modern web browser (Chrome, Firefox, Safari, Edge)
- JavaScript enabled
- Text-based PDF files (scanned PDFs not supported in MVP)

## Local Development

1. Clone or download this repository
2. Open `index.html` in your web browser
3. Upload a PDF and start listening!

No build process or server required - it's a static site that runs entirely in the browser.

## Deployment on GitHub Pages

### Option 1: Using GitHub Web Interface

1. Create a new repository on GitHub
2. Upload the following files to the repository:
   - `index.html`
   - `styles.css`
   - `app.js`
   - `README.md`
3. Go to repository Settings
4. Click on "Pages" in the left sidebar
5. Under "Source", select "Deploy from a branch"
6. Select `main` (or `master`) branch and `/ (root)` folder
7. Click "Save"
8. Wait for GitHub to deploy your site (usually takes 1-2 minutes)
9. Your site will be available at `https://yourusername.github.io/repository-name`

### Option 2: Using GitHub CLI

```bash
# Initialize git repository
git init

# Add all files
git add .

# Commit changes
git commit -m "Initial commit"

# Create repository on GitHub (replace with your details)
gh repo create audioleaf --public --source=.

# Push to GitHub
git branch -M main
git remote add origin https://github.com/yourusername/audioleaf.git
git push -u origin main

# Enable GitHub Pages
gh api repos/:owner/:repo/pages -X PUT -f source[branch]=main -f source[path]=/
```

### Option 3: Using Git Commands

```bash
# Initialize git repository
git init

# Add all files
git add .

# Commit changes
git commit -m "Initial commit"

# Add remote (replace with your repository URL)
git remote add origin https://github.com/yourusername/audioleaf.git

# Push to GitHub
git branch -M main
git push -u origin main
```

Then follow the steps in Option 1 to enable GitHub Pages through the web interface.

## File Structure

```
AudioLeaf/
├── index.html          # Main HTML structure
├── styles.css          # CSS styling and responsive design
├── app.js              # JavaScript application logic
└── README.md           # This file
```

## How It Works

1. **Upload**: User uploads a text-based PDF file
2. **Processing**: PDF.js extracts text from all pages
3. **Display**: PDF pages are rendered in the viewer, extracted text shown in the panel
4. **Playback**: Web Speech API reads the text aloud
5. **Navigation**: Users can navigate pages, control playback, and adjust settings

## Limitations (MVP)

- Only supports text-based PDFs (no OCR for scanned PDFs)
- No authentication or user accounts
- No backend services (everything runs in-browser)
- No AI summaries or advanced features
- Speech synthesis quality depends on browser voices

## Browser Compatibility

- Chrome/Edge: Full support
- Firefox: Full support
- Safari: Full support
- Mobile browsers: Full support (responsive design)

## Error Handling

The application handles:
- Invalid file types (non-PDF files)
- Large files (50MB limit)
- Empty PDFs
- PDF text extraction failures
- Browser speech API unavailability

## Future Enhancements

Potential features for future versions:
- OCR support for scanned PDFs
- AI-powered summaries
- User authentication and cloud sync
- Reading history and bookmarks
- Multiple language support
- Custom voice training
- Export audio as MP3

## License

This project is open source and available for educational purposes.

## Support

For issues or questions, please open an issue on the GitHub repository.

---

**AudioLeaf Version 1 MVP**  
"Listen to knowledge."
