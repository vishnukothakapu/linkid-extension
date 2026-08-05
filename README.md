<div align="center">

# LinkID Chrome Extension

### Auto-fill your professional identity into any job application.

[![LinkID](https://img.shields.io/badge/Powered%20by-LinkID-8B5CF6?style=flat-square)](https://linkid.qzz.io)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow?style=flat-square)](./LICENSE)

[Get LinkID](https://linkid.qzz.io) · [Main Web Repo](https://github.com/vishnukothakapu/linkid)

</div>

## 🔗 About the Original LinkID Project
This extension is a companion app to **[LinkID](https://linkid.qzz.io)** - an open-source platform designed to simplify your professional identity. 

Instead of pasting long, ugly URLs everywhere, LinkID gives you a single, clean username that maps to all your professional platforms. (e.g., `linkid.qzz.io/vishnu/github` redirects to your actual GitHub profile). 

The main platform is built with **Next.js**, **Prisma**, **PostgreSQL**, and **NextAuth**. You can view the original LinkID repository [here](https://github.com/vishnukothakapu/linkid).

---

## 🚀 Why this Extension?
Applying for jobs shouldn't mean manually typing out your GitHub, LinkedIn, and Portfolio URLs hundreds of times. 

This Chrome Extension securely connects to your LinkID profile and automatically detects and fills your links into Applicant Tracking Systems (ATS) like Workday, Greenhouse, and Lever.

## ✨ Features
- **One-Click Connect** - Securely authorize the extension directly from the LinkID website via an OAuth-style flow without ever typing a password.
- **Smart Field Detection** - Automatically identifies application fields for GitHub, LinkedIn, X, Portfolios, and more.
- **Raw URL Injection** - Bypasses strict ATS validators by injecting your original, raw platform URLs instead of the short-links.
- **Glassmorphism UI** - A beautiful, lightweight popup built with Vanilla CSS.

## 💻 Installation (Developer Mode)
Since the extension is currently in beta, you can install it manually in Chrome:

1. Clone or download this repository as a ZIP file and extract it.
2. Open Google Chrome and navigate to `chrome://extensions/`
3. Toggle **Developer mode** to ON (in the top right corner).
4. Click the **Load unpacked** button (top left corner).
5. Select this folder.
6. Open the extension from your toolbar, click **Connect LinkID**, and you're ready to auto-fill!

## 🛠️ Tech Stack
- **Client:** HTML, CSS (Glassmorphism), Vanilla JavaScript
- **API:** Next.js API Routes (communicates with the main LinkID web app)
- **Permissions:** Chrome Storage, ActiveTab, Scripting (Manifest V3)

## 📄 License
Distributed under the MIT License.
