import React, { useState, useMemo, useDeferredValue, useCallback } from "react";
import {
  SegmentedControl,
  SegmentedControlIndicator,
  SegmentedControlItem,
} from "@ui-sdk/react/segmented-control";
import {
  ArrowsDownUp,
  CaretLeft,
  CaretRight,
  CheckCircle,
  CheckSquare,
  Disc,
  Eye,
  Image as ImageIcon,
  MagnifyingGlass,
  Sparkle,
  Square,
  WarningCircle,
  X,
} from "@phosphor-icons/react";
import { ScanItem } from "../types/injector";

interface ScanViewProps {
  items: ScanItem[];
  selectedPaths: Set<string>;
  onToggleSelect: (path: string) => void;
  onSelectMany: (paths: string[]) => void;
  onClearSelection: () => void;
  onInspect: (item: ScanItem) => void;
  onInjectSingle: (item: ScanItem) => void;
  onInjectBatch: (items: ScanItem[]) => void;
  onConvertSingle: (item: ScanItem) => void;
  onConvertBatch: (items: ScanItem[]) => void;
}

type SortKey = "title" | "album" | "format" | "artwork" | "status";

interface TrackRowProps {
  item: ScanItem;
  isSelected: boolean;
  onToggleSelect: (path: string) => void;
  onInspect: (item: ScanItem) => void;
  onInjectSingle: (item: ScanItem) => void;
  onConvertSingle: (item: ScanItem) => void;
}

const TrackRow = React.memo(function TrackRow({
  item,
  isSelected,
  onToggleSelect,
  onInspect,
  onInjectSingle,
  onConvertSingle,
}: TrackRowProps) {
  const title = item.existing_tags.TITLE?.[0] || item.filename;
  const artist = item.existing_tags.ARTIST?.join(", ") || "Unknown artist";
  const album = item.existing_tags.ALBUM?.[0] || "—";
  const mins = Math.floor(item.duration_seconds / 60);
  const secs = Math.floor(item.duration_seconds % 60);
  const isWav = ["wav", "wave", "aiff", "aif"].includes(
    item.audio_format.toLowerCase()
  );

  return (
    <tr
      onDoubleClick={() => onInspect(item)}
      className={`transition-colors cursor-default border-b border-white/5 ${
        isSelected
          ? "bg-[#0A84FF]/12 hover:bg-[#0A84FF]/16"
          : "hover:bg-[#272727]/60"
      }`}
    >
      <td className="py-3 pl-4 pr-2">
        <button
          type="button"
          onClick={() => onToggleSelect(item.path)}
          aria-label={isSelected ? `Deselect ${title}` : `Select ${title}`}
          aria-pressed={isSelected}
          className="text-[#A1A1A6] hover:text-[#F5F5F7] flex items-center p-0.5 rounded-md cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0A84FF]"
        >
          {isSelected ? (
            <CheckSquare size={18} weight="fill" className="text-[#0A84FF]" />
          ) : (
            <Square size={18} weight="regular" />
          )}
        </button>
      </td>

      <td className="py-3 px-3 max-w-xs">
        <div className="body-5 text-[#F5F5F7] truncate">{title}</div>
        <div className="caption-5 text-[#A1A1A6] truncate tabular-nums">
          {artist} · {mins}:{secs.toString().padStart(2, "0")} ·{" "}
          <span className="font-mono text-[#6E6E73]">{item.filename}</span>
        </div>
      </td>

      <td className="py-3 px-3 body-6 text-[#A1A1A6] truncate max-w-44">
        {album}
      </td>

      <td className="py-3 px-3 text-center tabular-nums whitespace-nowrap">
        <span className="inline-block px-2 py-0.5 rounded-full caption-3 uppercase bg-[#272727] text-[#F5F5F7] border border-white/10">
          {item.audio_format}
        </span>
      </td>

      <td className="py-3 px-3 text-center tabular-nums whitespace-nowrap">
        {item.has_cover_art && item.cover_art_info ? (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#30D158]/15 text-[#30D158] border border-[#30D158]/30 caption-4">
            <ImageIcon size={12} weight="fill" />
            <span>
              {item.cover_art_info.width}×{item.cover_art_info.height}
            </span>
          </span>
        ) : (
          <span className="inline-block px-2 py-0.5 rounded-full bg-[#272727] text-[#A1A1A6] caption-5">
            None
          </span>
        )}
      </td>

      <td className="py-3 px-3 text-center whitespace-nowrap">
        {item.is_incomplete ? (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FF9F0A]/15 text-[#FF9F0A] border border-[#FF9F0A]/30 caption-4">
            <WarningCircle size={12} weight="fill" />
            <span>Incomplete</span>
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#30D158]/15 text-[#30D158] border border-[#30D158]/30 caption-4">
            <CheckCircle size={12} weight="fill" />
            <span>Complete</span>
          </span>
        )}
      </td>

      <td className="py-3 px-3">
        {item.missing_fields.length > 0 ? (
          <div className="flex flex-wrap gap-1 max-w-xs">
            {item.missing_fields.slice(0, 3).map((f) => (
              <span
                key={f}
                className="px-2 py-0.5 rounded-md bg-[#272727] text-[#A1A1A6] caption-5 border border-white/10"
              >
                {f}
              </span>
            ))}
            {item.missing_fields.length > 3 && (
              <span className="px-2 py-0.5 rounded-md bg-[#181818] text-[#6E6E73] caption-5 tabular-nums border border-white/10">
                +{item.missing_fields.length - 3}
              </span>
            )}
          </div>
        ) : (
          <span className="caption-5 text-[#6E6E73]">—</span>
        )}
      </td>

      <td className="py-3 px-4 text-right whitespace-nowrap">
        <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={() => onInspect(item)}
            title="Inspect track"
            aria-label={`Inspect ${title}`}
            className="apple-btn-secondary w-8 h-8 p-0 rounded-lg text-[#A1A1A6] hover:text-[#F5F5F7]"
          >
            <Eye size={14} weight="regular" />
          </button>
          {isWav ? (
            <button
              type="button"
              onClick={() => onConvertSingle(item)}
              title="Convert WAV to FLAC"
              aria-label={`Convert ${title} to FLAC`}
              className="apple-btn-secondary w-8 h-8 p-0 rounded-lg text-[#FF9F0A]"
            >
              <Disc size={14} weight="fill" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onInjectSingle(item)}
              title="Inject metadata"
              aria-label={`Inject metadata for ${title}`}
              className="apple-btn-primary w-8 h-8 p-0 rounded-lg"
            >
              <Sparkle size={14} weight="fill" />
            </button>
          )}
        </div>
      </td>
    </tr>
  );
});

export const ScanView: React.FC<ScanViewProps> = ({
  items,
  selectedPaths,
  onToggleSelect,
  onSelectMany,
  onClearSelection,
  onInspect,
  onInjectSingle,
  onInjectBatch,
  onConvertSingle,
  onConvertBatch,
}) => {
  const [filterFormat, setFilterFormat] = useState<string>("all");
  const [onlyIncomplete, setOnlyIncomplete] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [sortKey, setSortKey] = useState<SortKey>("title");
  const [sortAsc, setSortAsc] = useState<boolean>(true);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const PAGE_SIZE = 100;

  const deferredQuery = useDeferredValue(searchQuery);

  const handleSort = useCallback(
    (key: SortKey) => {
      if (sortKey === key) {
        setSortAsc(!sortAsc);
      } else {
        setSortKey(key);
        setSortAsc(true);
      }
      setCurrentPage(1);
    },
    [sortKey, sortAsc]
  );

  const handleResetFilters = useCallback(() => {
    setSearchQuery("");
    setFilterFormat("all");
    setOnlyIncomplete(false);
    setCurrentPage(1);
  }, []);

  const filteredItems = useMemo(() => {
    const query = deferredQuery.trim().toLowerCase();
    const base = items.filter((item) => {
      if (
        filterFormat !== "all" &&
        item.audio_format.toLowerCase() !== filterFormat
      ) {
        return false;
      }
      if (onlyIncomplete && !item.is_incomplete) {
        return false;
      }
      if (query) {
        const title = item.existing_tags.TITLE?.[0]?.toLowerCase() || "";
        const artist = item.existing_tags.ARTIST?.join(" ")?.toLowerCase() || "";
        const album = item.existing_tags.ALBUM?.[0]?.toLowerCase() || "";
        const filename = item.filename.toLowerCase();
        if (
          !title.includes(query) &&
          !artist.includes(query) &&
          !album.includes(query) &&
          !filename.includes(query)
        ) {
          return false;
        }
      }
      return true;
    });

    if (base.length <= 1) return base;

    const dir = sortAsc ? 1 : -1;
    return [...base].sort((a, b) => {
      if (sortKey === "title") {
        const tA = a.existing_tags.TITLE?.[0] || a.filename;
        const tB = b.existing_tags.TITLE?.[0] || b.filename;
        return tA.localeCompare(tB, undefined, { sensitivity: "base" }) * dir;
      }
      if (sortKey === "album") {
        const alA = a.existing_tags.ALBUM?.[0] || "";
        const alB = b.existing_tags.ALBUM?.[0] || "";
        return alA.localeCompare(alB, undefined, { sensitivity: "base" }) * dir;
      }
      if (sortKey === "format") {
        return a.audio_format.localeCompare(b.audio_format) * dir;
      }
      if (sortKey === "artwork") {
        const resA = a.cover_art_info?.width || 0;
        const resB = b.cover_art_info?.width || 0;
        return (resA - resB) * dir;
      }
      if (sortKey === "status") {
        return (Number(a.is_incomplete) - Number(b.is_incomplete)) * dir;
      }
      return 0;
    });
  }, [items, filterFormat, onlyIncomplete, deferredQuery, sortKey, sortAsc]);

  const totalPages = Math.max(1, Math.ceil(filteredItems.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);

  const paginatedItems = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredItems.slice(start, start + PAGE_SIZE);
  }, [filteredItems, safePage]);

  const { selectedItems, selectedWavItems, incompleteCount } = useMemo(() => {
    const sel: ScanItem[] = [];
    const wav: ScanItem[] = [];
    let inc = 0;

    for (const item of items) {
      if (item.is_incomplete) inc++;
      if (selectedPaths.has(item.path)) {
        sel.push(item);
        const fmt = item.audio_format.toLowerCase();
        if (fmt === "wav" || fmt === "wave" || fmt === "aiff" || fmt === "aif") {
          wav.push(item);
        }
      }
    }
    return {
      selectedItems: sel,
      selectedWavItems: wav,
      incompleteCount: inc,
    };
  }, [items, selectedPaths]);

  const allFilteredSelected =
    filteredItems.length > 0 &&
    filteredItems.every((i) => selectedPaths.has(i.path));

  const toggleSelectAllFiltered = useCallback(() => {
    if (allFilteredSelected) {
      onClearSelection();
    } else {
      onSelectMany(filteredItems.map((i) => i.path));
    }
  }, [allFilteredSelected, filteredItems, onClearSelection, onSelectMany]);

  return (
    <div className="flex flex-col h-full gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2 p-2 rounded-2xl bg-[#1F1F1F] border border-white/10 shrink-0">
        <div className="flex flex-wrap items-center gap-2 flex-1 min-w-0">
          <div className="relative w-full sm:w-64">
            <MagnifyingGlass
              size={14}
              weight="bold"
              className="text-[#A1A1A6] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            />
            <input
              type="text"
              placeholder="Search title, artist, album"
              aria-label="Search tracks by title, artist, or album"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full pl-8 pr-8 py-2 rounded-lg bg-[#181818] border border-white/10 body-6 text-[#F5F5F7] placeholder-[#6E6E73] focus:outline-none focus:border-[#0A84FF] focus:ring-1 focus:ring-[#0A84FF] transition-colors"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery("");
                  setCurrentPage(1);
                }}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-[#A1A1A6] hover:text-[#F5F5F7] p-1 rounded-md cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0A84FF]"
                title="Clear search"
                aria-label="Clear search"
              >
                <X size={12} weight="bold" />
              </button>
            )}
          </div>

          <SegmentedControl
            aria-label="Filter audio tracks by format"
            value={filterFormat}
            onValueChange={(val) => {
              if (val) {
                setFilterFormat(val);
                setCurrentPage(1);
              }
            }}
          >
            <SegmentedControlIndicator />
            <SegmentedControlItem value="all">All</SegmentedControlItem>
            <SegmentedControlItem value="flac">FLAC</SegmentedControlItem>
            <SegmentedControlItem value="mp3">MP3</SegmentedControlItem>
            <SegmentedControlItem value="wav">WAV</SegmentedControlItem>
          </SegmentedControl>

          <button
            type="button"
            onClick={() => {
              setOnlyIncomplete(!onlyIncomplete);
              setCurrentPage(1);
            }}
            aria-pressed={onlyIncomplete}
            className={`px-3 py-2 rounded-lg button-xsm border transition-colors tabular-nums cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0A84FF] ${
              onlyIncomplete
                ? "bg-[#FF9F0A]/15 text-[#FF9F0A] border-[#FF9F0A]/40"
                : "bg-[#181818] text-[#A1A1A6] border-white/10 hover:text-[#F5F5F7] hover:bg-[#272727]"
            }`}
          >
            Incomplete ({incompleteCount})
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {selectedItems.length > 0 ? (
            <>
              <span className="caption-4 text-[#A1A1A6] tabular-nums px-1">
                {selectedItems.length} selected
              </span>
              {selectedWavItems.length > 0 && (
                <button
                  type="button"
                  onClick={() => onConvertBatch(selectedWavItems)}
                  className="apple-btn-secondary rounded-lg button-xsm gap-2 text-[#FF9F0A] tabular-nums"
                >
                  <Disc size={14} weight="fill" />
                  <span>Encode WAV ({selectedWavItems.length})</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => onInjectBatch(selectedItems)}
                className="apple-btn-primary rounded-lg button-xsm gap-2 tabular-nums"
              >
                <Sparkle size={14} weight="fill" />
                <span>Inject selected ({selectedItems.length})</span>
              </button>
            </>
          ) : (
            incompleteCount > 0 && (
              <button
                type="button"
                onClick={() =>
                  onInjectBatch(items.filter((i) => i.is_incomplete))
                }
                className="apple-btn-primary rounded-lg button-xsm gap-2 tabular-nums"
              >
                <Sparkle size={14} weight="fill" />
                <span>Tag incomplete ({incompleteCount})</span>
              </button>
            )
          )}
        </div>
      </div>

      <div className="flex-1 overflow-hidden rounded-2xl bg-[#1F1F1F] border border-white/10 flex flex-col">
        <div className="flex-1 overflow-auto">
          <table className="w-full min-w-[760px] text-left border-collapse">
            <thead className="sticky top-0 bg-[#181818] border-b border-white/10 z-10 caption-4 text-[#A1A1A6] select-none">
              <tr>
                <th className="py-3 pl-4 pr-2 w-10">
                  <button
                    type="button"
                    onClick={toggleSelectAllFiltered}
                    aria-label={
                      allFilteredSelected
                        ? "Deselect all visible tracks"
                        : "Select all visible tracks"
                    }
                    className="text-[#A1A1A6] hover:text-[#F5F5F7] flex items-center p-0.5 rounded-md cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0A84FF]"
                    title="Select all visible tracks"
                  >
                    {allFilteredSelected ? (
                      <CheckSquare
                        size={18}
                        weight="fill"
                        className="text-[#0A84FF]"
                      />
                    ) : (
                      <Square size={18} weight="regular" />
                    )}
                  </button>
                </th>
                <th
                  onClick={() => handleSort("title")}
                  className={`py-3 px-3 cursor-pointer hover:text-[#F5F5F7] transition-colors ${
                    sortKey === "title" ? "text-[#F5F5F7]" : ""
                  }`}
                >
                  <div className="flex items-center gap-1">
                    <span>Track</span>
                    <ArrowsDownUp size={12} weight="bold" className="opacity-70" />
                  </div>
                </th>
                <th
                  onClick={() => handleSort("album")}
                  className={`py-3 px-3 cursor-pointer hover:text-[#F5F5F7] transition-colors ${
                    sortKey === "album" ? "text-[#F5F5F7]" : ""
                  }`}
                >
                  <div className="flex items-center gap-1">
                    <span>Album</span>
                    <ArrowsDownUp size={12} weight="bold" className="opacity-70" />
                  </div>
                </th>
                <th
                  onClick={() => handleSort("format")}
                  className={`py-3 px-3 text-center cursor-pointer hover:text-[#F5F5F7] transition-colors ${
                    sortKey === "format" ? "text-[#F5F5F7]" : ""
                  }`}
                >
                  Format
                </th>
                <th
                  onClick={() => handleSort("artwork")}
                  className={`py-3 px-3 text-center cursor-pointer hover:text-[#F5F5F7] transition-colors ${
                    sortKey === "artwork" ? "text-[#F5F5F7]" : ""
                  }`}
                >
                  Artwork
                </th>
                <th
                  onClick={() => handleSort("status")}
                  className={`py-3 px-3 text-center cursor-pointer hover:text-[#F5F5F7] transition-colors ${
                    sortKey === "status" ? "text-[#F5F5F7]" : ""
                  }`}
                >
                  Status
                </th>
                <th className="py-3 px-3">Missing tags</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {filteredItems.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-16 px-4 text-center">
                    <div className="max-w-sm mx-auto flex flex-col items-center">
                      <div className="w-12 h-12 rounded-2xl bg-[#272727] border border-white/10 flex items-center justify-center mb-4">
                        <MagnifyingGlass
                          size={22}
                          weight="regular"
                          className="text-[#A1A1A6]"
                        />
                      </div>
                      <div className="title-3 text-[#F5F5F7]">
                        No matching tracks
                      </div>
                      <p className="body-6 text-[#A1A1A6] mt-1">
                        Adjust your search query, format selector, or incomplete
                        filter to view tracks in this library.
                      </p>
                      <button
                        type="button"
                        onClick={handleResetFilters}
                        className="apple-btn-secondary rounded-lg button-sm mt-4"
                      >
                        Reset filters
                      </button>
                    </div>
                  </td>
                </tr>
              ) : (
                paginatedItems.map((item) => (
                  <TrackRow
                    key={item.path}
                    item={item}
                    isSelected={selectedPaths.has(item.path)}
                    onToggleSelect={onToggleSelect}
                    onInspect={onInspect}
                    onInjectSingle={onInjectSingle}
                    onConvertSingle={onConvertSingle}
                  />
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {totalPages > 1 && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 rounded-2xl bg-[#1F1F1F] border border-white/10 caption-2 text-[#A1A1A6] shrink-0">
          <span className="tabular-nums">
            Showing{" "}
            <span className="text-[#F5F5F7]">
              {(safePage - 1) * PAGE_SIZE + 1} to{" "}
              {Math.min(safePage * PAGE_SIZE, filteredItems.length)}
            </span>{" "}
            of <span className="text-[#F5F5F7]">{filteredItems.length}</span>{" "}
            tracks
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              disabled={safePage <= 1}
              className="apple-btn-secondary rounded-lg button-xsm gap-1"
              title="Previous page"
            >
              <CaretLeft size={14} weight="bold" />
              <span>Previous</span>
            </button>
            <span className="tabular-nums px-2 caption-4 text-[#F5F5F7]">
              Page {safePage} of {totalPages}
            </span>
            <button
              type="button"
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              disabled={safePage >= totalPages}
              className="apple-btn-secondary rounded-lg button-xsm gap-1"
              title="Next page"
            >
              <span>Next</span>
              <CaretRight size={14} weight="bold" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
