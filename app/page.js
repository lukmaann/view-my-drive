"use client";

import { useEffect, useState } from "react";

const EXAMPLE_REPO = "https://github.com/github/docs";

function collectFolderMap(node, result = {}) {
  result[node.path] = node;

  for (const child of node.children) {
    if (child.type === "folder") {
      collectFolderMap(child, result);
    }
  }

  return result;
}

function FolderTree({ node, selectedPath, onSelect }) {
  const isSelected = node.path === selectedPath;

  return (
    <li className="tree-node">
      <button
        type="button"
        className={`tree-button ${isSelected ? "is-selected" : ""}`}
        onClick={() => onSelect(node.path)}
      >
        <span className="tree-caret">{node.path ? "›" : "•"}</span>
        <span className="tree-name">{node.name}</span>
      </button>

      {node.children.some((child) => child.type === "folder") ? (
        <ul className="tree-list">
          {node.children
            .filter((child) => child.type === "folder")
            .map((child) => (
              <FolderTree
                key={child.path}
                node={child}
                selectedPath={selectedPath}
                onSelect={onSelect}
              />
            ))}
        </ul>
      ) : null}
    </li>
  );
}

function PreviewStage({ item }) {
  return (
    <div className="preview-stage">
      {item.kind === "image" ? (
        <img src={item.previewUrl || item.rawUrl} alt={item.name} loading="lazy" />
      ) : (
        <video src={item.previewUrl || item.rawUrl} controls preload="metadata" />
      )}
    </div>
  );
}

export default function Home() {
  const [repoUrl, setRepoUrl] = useState(EXAMPLE_REPO);
  const [repoData, setRepoData] = useState(null);
  const [selectedPath, setSelectedPath] = useState("");
  const [selectedMediaPath, setSelectedMediaPath] = useState("");
  const [status, setStatus] = useState("Paste a public GitHub repo URL to open it.");
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    if (!repoData) {
      return;
    }

    setSelectedPath(repoData.tree.path);
  }, [repoData]);

  const folderMap = repoData ? collectFolderMap(repoData.tree) : {};
  const activeFolder = repoData ? folderMap[selectedPath] || repoData.tree : null;
  const breadcrumbParts = activeFolder?.path ? activeFolder.path.split("/") : [];
  const childFolders = activeFolder
    ? activeFolder.children.filter((child) => child.type === "folder")
    : [];
  const mediaItems = activeFolder
    ? activeFolder.children.filter((child) => child.type === "media")
    : [];
  const selectedMedia =
    mediaItems.find((item) => item.path === selectedMediaPath) || mediaItems[0] || null;

  useEffect(() => {
    if (!repoData) {
      setSelectedMediaPath("");
      return;
    }

    const currentFolder = folderMap[selectedPath] || repoData.tree;
    const firstMedia = currentFolder.children.find((child) => child.type === "media");
    setSelectedMediaPath((currentSelectedPath) => {
      const stillExists = currentFolder.children.some(
        (child) => child.type === "media" && child.path === currentSelectedPath,
      );

      if (stillExists) {
        return currentSelectedPath;
      }

      return firstMedia?.path || "";
    });
  }, [repoData, selectedPath]);

  function selectRelativeMedia(direction) {
    if (!mediaItems.length) {
      return;
    }

    const currentIndex = selectedMedia
      ? mediaItems.findIndex((item) => item.path === selectedMedia.path)
      : -1;
    const safeIndex = currentIndex >= 0 ? currentIndex : 0;
    const nextIndex = (safeIndex + direction + mediaItems.length) % mediaItems.length;

    setSelectedMediaPath(mediaItems[nextIndex].path);
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setIsLoading(true);
    setError("");
    setStatus("Scanning repository and loading folders...");

    try {
      const response = await fetch("/api/repo", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ repoUrl }),
      });

      const payload = await response.json();

      if (!response.ok) {
        throw new Error(payload.error || "Unable to scan repository.");
      }

      setRepoData(payload);
      setStatus("Repository loaded.");
    } catch (requestError) {
      setRepoData(null);
      setError(requestError.message);
      setStatus("Repository scan failed.");
    } finally {
      setIsLoading(false);
    }
  }

  if (!repoData) {
    return (
      <main className="landing-shell">
        <section className="landing-panel">
          <p className="landing-label">Git Drive Viewer</p>
          <h1 className="landing-title">Open a GitHub repository</h1>
          <form className="landing-form" onSubmit={handleSubmit}>
            <input
              type="url"
              value={repoUrl}
              onChange={(event) => setRepoUrl(event.target.value)}
              placeholder="Paste a GitHub repository URL"
              aria-label="GitHub repository URL"
              required
            />
          </form>
          <div className="landing-meta">
            <button
              type="button"
              className="text-button"
              onClick={() => setRepoUrl(EXAMPLE_REPO)}
            >
              Use example
            </button>
            <span>{isLoading ? "Loading..." : status}</span>
          </div>
          {error ? <p className="error-copy centered-error">{error}</p> : null}
        </section>
      </main>
    );
  }

  return (
    <main className="finder-shell">
      <header className="finder-topbar">
        <div className="window-chrome" aria-hidden="true">
          <span className="chrome-dot red" />
          <span className="chrome-dot yellow" />
          <span className="chrome-dot green" />
        </div>

        <form className="finder-search" onSubmit={handleSubmit}>
          <input
            type="url"
            value={repoUrl}
            onChange={(event) => setRepoUrl(event.target.value)}
            placeholder="Paste a GitHub repository URL"
            aria-label="GitHub repository URL"
            required
          />
          <button type="submit" disabled={isLoading}>
            {isLoading ? "Loading" : "Open"}
          </button>
        </form>

        <div className="topbar-status">
          <span>{repoData.repo.fullName}</span>
          <small>{status}</small>
        </div>
      </header>

      <section className="finder-body">
        <aside className="sidebar">
          <div className="sidebar-group">
            <p className="sidebar-label">Repository</p>
            <h2>{repoData.repo.name}</h2>
            <span className="sidebar-branch">{repoData.repo.branch}</span>
          </div>

          <div className="tree-panel">
            <p className="sidebar-label">Folders</p>
            <ul className="tree-list root-tree">
              <FolderTree
                node={repoData.tree}
                selectedPath={selectedPath}
                onSelect={setSelectedPath}
              />
            </ul>
          </div>
        </aside>

        <section className="content-pane">
          <div className="content-header">
            <div>
              <p className="content-label">Current folder</p>
              <h1>{activeFolder.name}</h1>
            </div>
            <nav className="breadcrumbs" aria-label="Breadcrumb">
              <button type="button" onClick={() => setSelectedPath("")}>
                {repoData.tree.name}
              </button>
              {breadcrumbParts.map((part, index) => {
                const path = breadcrumbParts.slice(0, index + 1).join("/");

                return (
                  <button
                    key={path}
                    type="button"
                    onClick={() => setSelectedPath(path)}
                  >
                    {part}
                  </button>
                );
              })}
            </nav>
          </div>

          <div className="file-list">
            {childFolders.map((folder) => (
              <button
                key={folder.path}
                type="button"
                className="file-row folder-row"
                onClick={() => setSelectedPath(folder.path)}
              >
                <div className="file-main">
                  <span className="file-icon">▣</span>
                  <div>
                    <strong>{folder.name}</strong>
                    <small>Folder</small>
                  </div>
                </div>
              </button>
            ))}

            {mediaItems.map((item) => (
              <button
                key={item.path}
                type="button"
                className={`file-row media-row ${
                  selectedMedia?.path === item.path ? "is-active" : ""
                }`}
                onClick={() => setSelectedMediaPath(item.path)}
              >
                <div className="file-main">
                  <span className="file-icon">{item.kind === "image" ? "◫" : "▷"}</span>
                  <div>
                    <strong>{item.name}</strong>
                    <small>{item.kind === "image" ? "Image" : "Video"}</small>
                  </div>
                </div>
                <span className="file-meta">{item.name.split(".").at(-1)}</span>
              </button>
            ))}

            {!childFolders.length && !mediaItems.length ? (
              <div className="empty-state">
                <p>No folders or media files in this location.</p>
              </div>
            ) : null}
          </div>
        </section>

        <aside className="preview-pane">
          <div className="preview-header">
            <div>
              <p className="content-label">Preview</p>
              <h2>{selectedMedia ? selectedMedia.name : "No media selected"}</h2>
            </div>

            <div className="preview-nav">
              <button
                type="button"
                onClick={() => selectRelativeMedia(-1)}
                disabled={!mediaItems.length}
              >
                ←
              </button>
              <button
                type="button"
                onClick={() => selectRelativeMedia(1)}
                disabled={!mediaItems.length}
              >
                →
              </button>
            </div>
          </div>

          {selectedMedia ? (
            <>
              <PreviewStage item={selectedMedia} />
              <div className="preview-info">
                <div className="info-row">
                  <span>Type</span>
                  <strong>{selectedMedia.kind}</strong>
                </div>
                <div className="info-row wide">
                  <span>Path</span>
                  <strong>{selectedMedia.path}</strong>
                </div>
              </div>
              <div className="preview-links">
                <a
                  href={selectedMedia.previewUrl || selectedMedia.rawUrl}
                  target="_blank"
                  rel="noreferrer"
                >
                  Open file
                </a>
                <a href={selectedMedia.githubUrl} target="_blank" rel="noreferrer">
                  View on GitHub
                </a>
              </div>
            </>
          ) : (
            <div className="empty-state preview-empty">
              <p>Select a picture or video to preview it here.</p>
            </div>
          )}
        </aside>
      </section>
    </main>
  );
}
