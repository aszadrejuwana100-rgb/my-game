import React, { useMemo, useState } from 'react';
import JSZip from 'jszip';
import { Check, Copy, Download, FileCode2, FolderOpen } from 'lucide-react';
import {
  APK_AUDIT_CHECKLIST,
  GODOT_PROJECT_FILES,
  GodotProjectFile,
  SCENE_TREE_GUIDE,
} from '../lib/godotProjectFiles';

const CATEGORIES: GodotProjectFile['category'][] = [
  'Config & CI',
  'Autoloads',
  'UI Screens',
  'Components & FX',
  'Chapter 01',
];

export function GodotProjectView() {
  const [selectedPath, setSelectedPath] = useState(GODOT_PROJECT_FILES[0].path);
  const [copied, setCopied] = useState(false);
  const [zipBusy, setZipBusy] = useState(false);
  const [zipMessage, setZipMessage] = useState('');

  const selectedFile = useMemo(
    () => GODOT_PROJECT_FILES.find((f) => f.path === selectedPath) ?? GODOT_PROJECT_FILES[0],
    [selectedPath],
  );

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(selectedFile.content);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const handleDownloadSingle = () => {
    const blob = new Blob([selectedFile.content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = selectedFile.path.split('/').pop() ?? 'file.txt';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadZip = async () => {
    setZipBusy(true);
    setZipMessage('');
    try {
      const zip = new JSZip();
      for (const file of GODOT_PROJECT_FILES) {
        zip.file(file.path, file.content);
      }
      try {
        const iconRes = await fetch('./assets/aistudio/100_doors_under_1mb_06fc9d6b.jpg');
        if (iconRes.ok) {
          const iconBlob = await iconRes.blob();
          zip.file('icon.jpg', iconBlob);
        }
      } catch {
        // fallback icon.svg remains included
      }
      zip.file(
        'README.md',
        `# 100-doors-escape (Godot 4.3 Android)

Complete audited Godot 4.3 mobile portrait project (1080x1920, Mobile renderer) with custom game icon (\`icon.jpg\`), ready for GitHub Actions APK export.

## Quick Start (GitHub Actions APK Build)
1. Push all files (including \`.github/workflows/build_android_apk.yml\`) to a GitHub repository.
2. Replace \`OWNER_GMAIL\` and \`OWNER_UPDATE_KEY\` in \`autoload/auth_owner_manager.gd\`.
3. Open the **Actions** tab → **Build Android APK (Godot 4.3)** → **Run workflow**.
4. Download the generated **100-doors-escape-apk** artifact.
`,
      );
      const blob = await zip.generateAsync({ type: 'blob' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = '100-doors-escape-godot4-github-ready.zip';
      a.click();
      URL.revokeObjectURL(url);
      setZipMessage('Downloaded 100-doors-escape-godot4-github-ready.zip');
    } catch {
      setZipMessage('Could not package zip archive. Try downloading individual files.');
    } finally {
      setZipBusy(false);
    }
  };

  return (
    <div className="mx-auto w-full max-w-[1280px] px-5 py-8">
      <div className="flex flex-col justify-between gap-4 border-b border-white/10 pb-6 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-medium text-[#d4a259]">Godot 4.3 · Android Mobile Renderer</p>
          <h1 className="mt-1 text-2xl font-semibold text-[#f4ede2]" style={{ fontFamily: 'var(--font-display)' }}>
            Audited Godot 4 Project Files
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm text-[#a8a093]">
            Every script, scene, shader, config, and GitHub Actions workflow has been formatted cleanly and audited for headless Android APK export.
          </p>
        </div>

        <button
          type="button"
          onClick={handleDownloadZip}
          disabled={zipBusy}
          className="flex h-10 shrink-0 cursor-pointer items-center gap-2 rounded-lg bg-[#d4a259] px-4 text-xs font-semibold text-[#130f0a] transition-colors hover:bg-[#e1b46f] disabled:opacity-60"
        >
          <Download className="h-4 w-4" aria-hidden="true" />
          <span className="whitespace-nowrap">{zipBusy ? 'Packaging...' : 'Download Project (.zip)'}</span>
        </button>
      </div>

      {zipMessage && <p className="mt-3 text-xs text-emerald-300">{zipMessage}</p>}

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-[290px_1fr]">
        {/* File Tree */}
        <aside className="rounded-xl border border-white/10 bg-[#100e13] p-4">
          <div className="space-y-5">
            {CATEGORIES.map((category) => {
              const items = GODOT_PROJECT_FILES.filter((f) => f.category === category);
              return (
                <div key={category}>
                  <p className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold tracking-wider text-[#9c9488] uppercase">
                    <FolderOpen className="h-3.5 w-3.5 text-[#d4a259]" aria-hidden="true" />
                    <span>{category}</span>
                  </p>
                  <ul className="space-y-1">
                    {items.map((file) => {
                      const active = file.path === selectedFile.path;
                      return (
                        <li key={file.path}>
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedPath(file.path);
                              setCopied(false);
                            }}
                            className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition-colors ${
                              active
                                ? 'bg-[#d4a259]/15 font-medium text-[#f5d9a4]'
                                : 'text-[#c8bfb0] hover:bg-white/5 hover:text-white'
                            }`}
                          >
                            <span className="flex min-w-0 items-center gap-1.5">
                              <FileCode2 className="h-3.5 w-3.5 shrink-0 text-[#8f877a]" aria-hidden="true" />
                              <span className="truncate font-mono text-[11px]">{file.path.split('/').pop()}</span>
                            </span>
                            <span className="shrink-0 text-[10px] text-[#9b9385] capitalize">{file.status}</span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              );
            })}
          </div>
        </aside>

        {/* Code Viewer */}
        <section className="flex min-w-0 flex-col rounded-xl border border-white/10 bg-[#100e13]">
          <div className="flex flex-col justify-between gap-3 border-b border-white/10 px-5 py-4 sm:flex-row sm:items-center">
            <div className="min-w-0">
              <p className="truncate font-mono text-sm font-medium text-[#f4ede2]">{selectedFile.path}</p>
              <p className="mt-1 text-xs leading-relaxed text-[#a8a093]">{selectedFile.auditNote}</p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={handleCopy}
                className="flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-white/15 px-3 text-xs font-medium text-[#ece6db] hover:border-[#d4a259]/50"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-emerald-300" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copied ? 'Copied' : 'Copy'}</span>
              </button>
              <button
                type="button"
                onClick={handleDownloadSingle}
                className="flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-white/15 px-3 text-xs font-medium text-[#ece6db] hover:border-[#d4a259]/50"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Save</span>
              </button>
            </div>
          </div>
          <pre className="max-h-[600px] overflow-auto p-5 font-mono text-xs leading-relaxed text-[#ddd5c7]">
            <code>{selectedFile.content}</code>
          </pre>
        </section>
      </div>
    </div>
  );
}

export function ApkChecklistView() {
  return (
    <div className="mx-auto w-full max-w-[1100px] px-5 py-8">
      <div className="border-b border-white/10 pb-6">
        <p className="text-xs font-medium text-[#d4a259]">GitHub Actions Android Export</p>
        <h1 className="mt-1 text-2xl font-semibold text-[#f4ede2]" style={{ fontFamily: 'var(--font-display)' }}>
          APK Build Audit & Scene Tree Guide
        </h1>
        <p className="mt-1.5 max-w-2xl text-sm text-[#a8a093]">
          Issues caught across your submitted Godot 4 files, fixes already applied inside the downloadable project zip, and the full connected node hierarchy.
        </p>
      </div>

      {/* Audit items — clean editorial hairline dividers, no card soup */}
      <div className="mt-6 divide-y divide-white/10 border-b border-white/10">
        {APK_AUDIT_CHECKLIST.map((item, idx) => (
          <div key={item.id} className="grid grid-cols-1 gap-2 py-5 md:grid-cols-[120px_1fr]">
            <div className="text-xs text-[#9c9488] tabular-nums">
              <span>{String(idx + 1).padStart(2, '0')}</span>
              <span className="mx-1.5" aria-hidden="true">·</span>
              <span className={item.severity === 'Critical' ? 'text-[#e59866]' : item.severity === 'Ready' ? 'text-emerald-300' : 'text-[#d4a259]'}>
                {item.severity}
              </span>
            </div>
            <div>
              <h2 className="text-sm font-semibold text-[#f4ede2]">{item.title}</h2>
              <p className="mt-0.5 font-mono text-[11px] text-[#9b9385]">{item.file}</p>
              <p className="mt-2 max-w-3xl text-sm leading-relaxed text-[#b8afa0]">{item.detail}</p>
            </div>
          </div>
        ))}
      </div>

      {/* Complete .tscn Scene Tree Instructions */}
      <div className="mt-10">
        <h2 className="text-lg font-semibold text-[#f4ede2]" style={{ fontFamily: 'var(--font-display)' }}>
          Connected Scene Trees (.tscn Reference)
        </h2>
        <p className="mt-1 text-sm text-[#a8a093]">
          All node paths and signal connections verified against your autoloads and scripts.
        </p>

        <div className="mt-5 grid grid-cols-1 gap-5 md:grid-cols-2">
          {SCENE_TREE_GUIDE.map((entry) => (
            <div key={entry.scene} className="rounded-xl border border-white/10 bg-[#100e13] p-4">
              <p className="font-mono text-xs font-medium text-[#d4a259]">{entry.scene}</p>
              <p className="mt-0.5 text-[11px] text-[#9c9488]">Script: {entry.script}</p>
              <pre className="mt-3 overflow-x-auto font-mono text-[11px] leading-relaxed text-[#d7cfc1]">
                <code>{entry.tree}</code>
              </pre>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
