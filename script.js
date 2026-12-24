const USER = "midnights-bloom";
const REPO = "midnights.bloom-gallery";
const ROOT = "Assets";

const LAST_ADDITIONS_COUNT = 10;
const LAST_ADDITIONS_CACHE_KEY = "midnights_last_additions_v1";
const LAST_ADDITIONS_TTL_MS = 1000 * 60 * 15; // 15 min de cache

const gallery = document.getElementById("gallery");
const back = document.getElementById("back");
const lastAdditionsSection = document.getElementById("lastAdditionsSection");
const lastAdditionsGrid = document.getElementById("lastAdditionsGrid");

let currentPath = ROOT;
let history = [];

let currentImages = [];
let currentImageIndex = 0;
const prevImage = document.getElementById("prevImage");
const nextImage = document.getElementById("nextImage");
const breadcrumb = document.getElementById("breadcrumb");

async function getFolder(path) {
    try {
        const url = `https://api.github.com/repos/${USER}/${REPO}/contents/${path}`;
        const res = await fetch(url);
        const data = await res.json();
        return Array.isArray(data) ? data : [];
    } catch (e) {
        return [];
    }
}

function showFolders(folders) {
    folders.forEach(folder => {
        const card = document.createElement("div");
        card.className = "folder";
        card.setAttribute("data-name", folder.name.toLowerCase());
        card.innerHTML = `
            <img class="folder-icon" src="./Pngs/folder.png" alt="folder">
            <div class="name">${folder.name}</div>
        `;

        card.onclick = () => {
            history.push(currentPath);
            currentPath = folder.path;
            window.location.hash = folder.path;
            loadFolder(currentPath);
        };

        gallery.appendChild(card);
    });
}

function showImages(images) {
    images.forEach(image => {
        const isAvatarFolder = currentPath.toLowerCase().includes("avatars");
        const isGif = image.name.toLowerCase().endsWith(".gif") && !isAvatarFolder;
        const isCrackship = currentPath.toLowerCase().includes("crackships");

        const card = document.createElement("div");
        card.className = "icon";
        card.innerHTML = `
            <img class="${isGif ? "gif-img" : ""} ${isCrackship ? "crackship-img" : ""}" src="${image.download_url}" alt="">
            <button class="copy" title="Copier l'URL">⧉</button>
        `;
        const button = card.querySelector(".copy");
        const img = card.querySelector("img");

        img.onclick = () => {
            currentImageIndex = images.indexOf(image);
            openPreview();
        };

        button.onclick = (e) => {
            e.stopPropagation();
            navigator.clipboard.writeText(image.download_url);
            button.textContent = "✓";
            setTimeout(() => {
                button.textContent = "⧉";
            }, 1000);
        };
        gallery.appendChild(card);
    });
}

async function fetchRecentCommits(limit = 25) {
    try {
        const url = `https://api.github.com/repos/${USER}/${REPO}/commits?per_page=${limit}`;
        const res = await fetch(url);
        if (!res.ok) return [];
        const data = await res.json();
        return Array.isArray(data) ? data : [];
    } catch (e) {
        return [];
    }
}

async function fetchCommitFiles(sha) {
    try {
        const url = `https://api.github.com/repos/${USER}/${REPO}/commits/${sha}`;
        const res = await fetch(url);
        if (!res.ok) return null;
        return await res.json();
    } catch (e) {
        return null;
    }
}

async function getLastAdditions() {
    try {
        const cached = sessionStorage.getItem(LAST_ADDITIONS_CACHE_KEY);
        if (cached) {
            const parsed = JSON.parse(cached);
            if (Date.now() - parsed.timestamp < LAST_ADDITIONS_TTL_MS && Array.isArray(parsed.items)) {
                return parsed.items;
            }
        }
    } catch (e) {}

    const commits = await fetchRecentCommits(20);
    const seenPaths = new Set();
    const items = [];

    for (const commit of commits) {
        if (items.length >= LAST_ADDITIONS_COUNT) break;
        const detail = await fetchCommitFiles(commit.sha);
        if (!detail || !Array.isArray(detail.files)) continue;

        const commitDate = commit.commit?.author?.date || "";

        for (const file of detail.files) {
            if (items.length >= LAST_ADDITIONS_COUNT) break;
            if (file.status === "removed") continue;
            if (!file.filename.startsWith(`${ROOT}/`)) continue;
            if (!/\.(png|jpg|jpeg|webp|gif|svg)$/i.test(file.filename)) continue;
            if (seenPaths.has(file.filename)) continue;

            seenPaths.add(file.filename);
            const encodedPath = file.filename.split("/").map(encodeURIComponent).join("/");
            const rawUrl = `https://raw.githubusercontent.com/${USER}/${REPO}/main/${encodedPath}`;
            const lower = file.filename.toLowerCase();

            items.push({
                name: file.filename.split("/").pop(),
                path: file.filename,
                download_url: rawUrl,
                date: commitDate,
                isGif: lower.endsWith(".gif") && !lower.includes("/avatars/"),
                isCrackship: lower.includes("/crackships/")
            });
        }
    }

    try {
        sessionStorage.setItem(
            LAST_ADDITIONS_CACHE_KEY,
            JSON.stringify({ timestamp: Date.now(), items })
        );
    } catch (e) {}

    return items;
}

function getParentFolderPath(filePath) {
    const parts = filePath.split("/");
    parts.pop();
    return parts.join("/") || ROOT;
}

function navigateToFolder(targetPath) {
    history.push(currentPath);
    currentPath = targetPath;
    window.location.hash = targetPath === ROOT ? "" : targetPath;
    loadFolder(currentPath);
    document.querySelector(".toolbar")?.scrollIntoView({ behavior: "smooth" });
}

function renderLastAdditions(items) {
    if (!lastAdditionsGrid) return;
    lastAdditionsGrid.innerHTML = "";

    if (!items.length) {
        lastAdditionsSection.classList.add("hidden");
        return;
    }

    items.forEach(image => {
        const card = document.createElement("div");
        card.className = "icon";
        card.innerHTML = `
            <img class="${image.isGif ? "gif-img" : ""} ${image.isCrackship ? "crackship-img" : ""}" src="${image.download_url}" alt="">
            <button class="copy" title="Copier l'URL">⧉</button>
        `;

        const button = card.querySelector(".copy");
        const img = card.querySelector("img");

        img.onclick = () => {
            const targetFolder = getParentFolderPath(image.path);
            navigateToFolder(targetFolder);
        };

        button.onclick = (e) => {
            e.stopPropagation();
            navigator.clipboard.writeText(image.download_url);
            button.textContent = "✓";
            setTimeout(() => {
                button.textContent = "⧉";
            }, 1000);
        };

        lastAdditionsGrid.appendChild(card);
    });
}

async function toggleLastAdditions(path) {
    if (!lastAdditionsSection) return;
    const isRoot = path.toLowerCase() === ROOT.toLowerCase();

    if (!isRoot) {
        lastAdditionsSection.classList.add("hidden");
        return;
    }

    lastAdditionsSection.classList.remove("hidden");
    const items = await getLastAdditions();
    renderLastAdditions(items);
}

async function loadFolder(path) {
    gallery.innerHTML = "";

    const isRoot = path.toLowerCase() === ROOT.toLowerCase();
    gallery.classList.toggle("home-grid", isRoot);
    toggleLastAdditions(path);

    const files = await getFolder(path);

    const folders = files.filter(f => f.type === "dir");
    folders.sort((a, b) => {
        const numA = parseInt((a.name.match(/\d+/) || [0])[0], 10);
        const numB = parseInt((b.name.match(/\d+/) || [0])[0], 10);
        return numB - numA;
    });

    const images = files.filter(
        f => f.type === "file" && /\.(png|jpg|jpeg|webp|gif|svg)$/i.test(f.name)
    );
    images.sort((a, b) => {
        const numA = parseInt((a.name.match(/\d+/) || [0])[0], 10);
        const numB = parseInt((b.name.match(/\d+/) || [0])[0], 10);
        return numB - numA;
    });

    currentImages = images;

    showFolders(folders);
    showImages(images);

    if (path !== ROOT) {
        back.classList.remove("hidden");
    } else {
        back.classList.add("hidden");
    }

    updateBreadcrumb(path);

    const searchWrapper = document.getElementById("searchWrapper");
    const searchInput = document.getElementById("folderSearch");

    const parts = path.split("/");
    const rootFolderName = parts[1] ? parts[1].toLowerCase() : "";
    const isAvatarsOrCrackships =
        parts.length === 2 &&
        parts[0].toLowerCase() === "assets" &&
        (rootFolderName === "avatars" || rootFolderName === "crackships");

    if (searchWrapper && searchInput) {
        if (isAvatarsOrCrackships) {
            searchWrapper.style.display = "block";
            searchInput.value = "";
            filterFolders();
        } else {
            searchWrapper.style.display = "none";
        }
    }

    const creditsElement = document.getElementById("crackshipCredits");
    if (creditsElement) {
        const isExactlyCrackshipsRoot =
            path.toLowerCase().endsWith("/crackships") ||
            path.toLowerCase() === "assets/crackships";

        if (isExactlyCrackshipsRoot) {
            creditsElement.innerHTML = "Tous les gifs d'origine appartiennent à leurs créateurs respectifs et aux auteurs des gif hunts. Colorisations et éditions par midnights.bloom.<br>All original gif resources belong to their respective creators and gif hunt makers. Colorings and edits by midnights.bloom.";
            creditsElement.style.display = "block";
        } else {
            creditsElement.innerHTML = "";
            creditsElement.style.display = "none";
        }
    }
}

back.onclick = () => {
    if (history.length > 0) {
        currentPath = history.pop();
    } else {
        currentPath = ROOT;
    }
    window.location.hash = currentPath === ROOT ? "" : currentPath;
    loadFolder(currentPath);
};

const preview = document.getElementById("preview");
const previewImage = document.getElementById("previewImage");

function openPreview() {
    if (!preview || !previewImage) return;

    previewImage.src = currentImages[currentImageIndex].download_url;
    preview.classList.remove("hidden", "hide");

    requestAnimationFrame(() => {
        preview.classList.add("show");
    });
}

function hidePreview() {
    if (!preview || !previewImage) return;

    preview.classList.remove("show");
    preview.classList.add("hide");

    setTimeout(() => {
        preview.classList.add("hidden");
        preview.classList.remove("hide");
        previewImage.src = "";
    }, 250);
}

if (preview) {
    preview.onclick = (e) => {
        if (e.target === preview) {
            hidePreview();
        }
    };
}

prevImage.onclick = (e) => {
    e.stopPropagation();
    showImage(currentImageIndex - 1);
};

nextImage.onclick = (e) => {
    e.stopPropagation();
    showImage(currentImageIndex + 1);
};

function showImage(index) {
    if (index < 0) {
        index = currentImages.length - 1;
    } else if (index >= currentImages.length) {
        index = 0;
    }

    currentImageIndex = index;
    previewImage.src = currentImages[currentImageIndex].download_url;
}

function updateBreadcrumb(path) {
    if (!breadcrumb) return;

    const parts = path.split("/");

    if (parts[0] === ROOT) {
        parts.shift();
    }

    breadcrumb.textContent = parts.length ? parts.join(" / ") : "accueil";
}

function filterFolders() {
    const input = document.getElementById("folderSearch").value.toLowerCase().trim();
    const folderCards = document.querySelectorAll(".folder");
    const isCrackshipFolder = currentPath.toLowerCase().includes("crackships");

    folderCards.forEach(card => {
        const name = card.getAttribute("data-name");
        let isMatch = false;

        if (isCrackshipFolder) {
            const words = name.split(/[\s&_]+/).filter(Boolean);
            isMatch = words.some(word => word.startsWith(input));
        } else {
            isMatch = name.startsWith(input);
        }

        card.style.display = (input === "" || isMatch) ? "" : "none";
    });
}

async function initFromHash() {
    const hash = decodeURIComponent(window.location.hash.substring(1));
    if (!hash || !hash.toLowerCase().startsWith(ROOT.toLowerCase())) {
        loadFolder(ROOT);
        return;
    }

    const segments = hash.split("/");
    let pathAcc = segments[0];
    let foundError = false;

    for (let i = 1; i < segments.length; i++) {
        const files = await getFolder(pathAcc);
        const targetSegment = segments[i].toLowerCase();
        const found = files.find(f => f.type === "dir" && f.name.toLowerCase() === targetSegment);

        if (found) {
            pathAcc = found.path;
        } else {
            foundError = true;
            break;
        }
    }

    if (foundError) {
        currentPath = ROOT;
        window.location.hash = "";
    } else {
        currentPath = pathAcc;
    }

    loadFolder(currentPath);
}

initFromHash();
