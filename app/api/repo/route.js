import { NextResponse } from "next/server";

const IMAGE_EXTENSIONS = new Set([
  "avif",
  "bmp",
  "gif",
  "jpeg",
  "jpg",
  "png",
  "svg",
  "webp",
]);

const VIDEO_EXTENSIONS = new Set([
  "m4v",
  "mov",
  "mp4",
  "mpeg",
  "mpg",
  "ogv",
  "webm",
]);

function parseRepoUrl(value) {
  try {
    const url = new URL(value);

    if (url.hostname !== "github.com") {
      return null;
    }

    const parts = url.pathname.split("/").filter(Boolean);

    if (parts.length < 2) {
      return null;
    }

    return {
      owner: parts[0],
      repo: parts[1].replace(/\.git$/i, ""),
    };
  } catch {
    return null;
  }
}

function getExtension(path) {
  const segments = path.split(".");
  return segments.length > 1 ? segments.at(-1).toLowerCase() : "";
}

function getMediaKind(path) {
  const extension = getExtension(path);

  if (IMAGE_EXTENSIONS.has(extension)) {
    return "image";
  }

  if (VIDEO_EXTENSIONS.has(extension)) {
    return "video";
  }

  return null;
}

function createFolder(name, path = "") {
  return {
    type: "folder",
    name,
    path,
    children: [],
    descendantMediaCount: 0,
  };
}

function pruneFolder(folder) {
  const prunedChildren = [];
  let mediaCount = 0;

  for (const child of folder.children) {
    if (child.type === "media") {
      prunedChildren.push(child);
      mediaCount += 1;
      continue;
    }

    const pruned = pruneFolder(child);

    if (pruned.descendantMediaCount > 0) {
      prunedChildren.push(pruned);
      mediaCount += pruned.descendantMediaCount;
    }
  }

  prunedChildren.sort((first, second) => {
    if (first.type === second.type) {
      return first.name.localeCompare(second.name);
    }

    return first.type === "folder" ? -1 : 1;
  });

  return {
    ...folder,
    children: prunedChildren,
    descendantMediaCount: mediaCount,
  };
}

function countFolders(folder) {
  return folder.children
    .filter((child) => child.type === "folder")
    .reduce((total, child) => total + 1 + countFolders(child), 0);
}

function buildTree(treeItems, owner, repo, branch) {
  const root = createFolder(repo);
  const folderMap = new Map([["", root]]);
  let imageCount = 0;
  let videoCount = 0;

  for (const item of treeItems) {
    if (item.type !== "blob") {
      continue;
    }

    const mediaKind = getMediaKind(item.path);

    if (!mediaKind) {
      continue;
    }

    const pathSegments = item.path.split("/");
    const fileName = pathSegments.at(-1);
    const folderSegments = pathSegments.slice(0, -1);
    let currentPath = "";
    let currentFolder = root;

    for (const segment of folderSegments) {
      currentPath = currentPath ? `${currentPath}/${segment}` : segment;

      if (!folderMap.has(currentPath)) {
        const nextFolder = createFolder(segment, currentPath);
        folderMap.set(currentPath, nextFolder);
        currentFolder.children.push(nextFolder);
      }

      currentFolder = folderMap.get(currentPath);
    }

    const encodedPath = item.path
      .split("/")
      .map((segment) => encodeURIComponent(segment))
      .join("/");

    currentFolder.children.push({
      type: "media",
      kind: mediaKind,
      name: fileName,
      path: item.path,
      rawUrl: `https://raw.githubusercontent.com/${owner}/${repo}/${branch}/${encodedPath}`,
      previewUrl: `https://cdn.jsdelivr.net/gh/${owner}/${repo}@${branch}/${encodedPath}`,
      githubUrl: `https://github.com/${owner}/${repo}/blob/${branch}/${encodedPath}`,
    });

    if (mediaKind === "image") {
      imageCount += 1;
    } else {
      videoCount += 1;
    }
  }

  const tree = pruneFolder(root);

  return {
    tree,
    stats: {
      folderCount: countFolders(tree),
      imageCount,
      videoCount,
    },
  };
}

async function fetchJson(url) {
  const response = await fetch(url, {
    headers: {
      Accept: "application/vnd.github+json",
      "User-Agent": "git-drive-viewer",
    },
    cache: "no-store",
  });

  if (!response.ok) {
    if (response.status === 404) {
      throw new Error("Repository not found. Please use a public GitHub repository URL.");
    }

    if (response.status === 403) {
      throw new Error("GitHub rate limit reached. Please try again in a little while.");
    }

    throw new Error("GitHub request failed while loading repository data.");
  }

  return response.json();
}

export async function POST(request) {
  try {
    const { repoUrl } = await request.json();
    const parsedRepo = parseRepoUrl(repoUrl);

    if (!parsedRepo) {
      return NextResponse.json(
        { error: "Please enter a valid public GitHub repository URL." },
        { status: 400 },
      );
    }

    const repository = await fetchJson(
      `https://api.github.com/repos/${parsedRepo.owner}/${parsedRepo.repo}`,
    );
    const defaultBranch = repository.default_branch;
    const treeResponse = await fetchJson(
      `https://api.github.com/repos/${parsedRepo.owner}/${parsedRepo.repo}/git/trees/${defaultBranch}?recursive=1`,
    );

    const { tree, stats } = buildTree(
      treeResponse.tree || [],
      parsedRepo.owner,
      parsedRepo.repo,
      defaultBranch,
    );

    return NextResponse.json({
      repo: {
        owner: parsedRepo.owner,
        name: parsedRepo.repo,
        fullName: repository.full_name,
        branch: defaultBranch,
      },
      tree,
      stats,
    });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Unable to load repository details.",
      },
      { status: 500 },
    );
  }
}
