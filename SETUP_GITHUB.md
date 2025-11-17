# Setting Up GitHub Repository

Follow these steps to create and push the extension to GitHub:

## 1. Create GitHub Repository

1. Go to https://github.com/new
2. Repository name: `mans-importer`
3. Description: "SillyTavern extension for importing MANS Framework configurations"
4. Set to **Public** (or Private if you prefer)
5. **Do NOT** initialize with README, .gitignore, or license (we already have these)
6. Click "Create repository"

## 2. Update Repository URL in Files

Before pushing, update the placeholder URLs:

1. Edit `manifest.json`:
   - Replace `YOUR_USERNAME` with your GitHub username

2. Edit `README.md`:
   - Replace all instances of `YOUR_USERNAME` with your GitHub username

## 3. Push to GitHub

Run these commands in the extension directory:

```bash
cd /home/orb/SillyTavern/MANS-V4/extension

# Add all files
git add .

# Make initial commit
git commit -m "Initial commit: MANS Framework Importer extension"

# Rename branch to main (if needed)
git branch -M main

# Add your GitHub repository as remote (replace YOUR_USERNAME)
git remote add origin https://github.com/YOUR_USERNAME/mans-importer.git

# Push to GitHub
git push -u origin main
```

## 4. Install via SillyTavern

Once pushed to GitHub:

1. Open SillyTavern
2. Go to **Extensions** → **Install extension**
3. Enter: `https://github.com/YOUR_USERNAME/mans-importer.git`
4. Select branch: `main`
5. Click **Install**

## Important Notes

- Make sure you're in `/home/orb/SillyTavern/MANS-V4/extension` directory
- **DO NOT** run git commands in the SillyTavern directory
- The extension repository is completely separate from SillyTavern's repository

