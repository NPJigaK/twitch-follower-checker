import { useId, useLayoutEffect, useState, type KeyboardEvent } from "react";
import Link from "next/link";
import SortIcon from "@mui/icons-material/Sort";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import type {
  ColDef,
  GridSizeChangedEvent,
  ICellRendererParams,
  IHeaderParams,
} from "ag-grid-community";
import type { Follower } from "@/lib/twitchApi";
import styles from "./FollowerLists.module.css";

export function formatToLocaleString(date: Date): string {
  return date.toLocaleString(undefined, {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

function ProfileLink({ login }: { login: string }) {
  return (
    <Link
      href={`https://www.twitch.tv/${login}`}
      target="_blank"
      rel="noopener noreferrer"
      className={styles.profile}
    >
      {login}
    </Link>
  );
}

// The name can grow by many lines above the focused button. Scroll just
// enough to show the ID, keeping the button in view even for very long IDs.
function revealDetails(button: HTMLButtonElement, detailsId: string) {
  if (!button.isConnected) return;
  const bounds = button.getBoundingClientRect();
  const details = document.getElementById(detailsId);
  const viewport = window.visualViewport;
  const top = Math.max(
    viewport?.offsetTop ?? 0,
    parseFloat(getComputedStyle(button).scrollMarginTop)
  );
  const bottom =
    (viewport?.offsetTop ?? 0) + (viewport?.height ?? window.innerHeight) - 12;
  const end = details && !details.hidden ? details.getBoundingClientRect().bottom : bounds.bottom;
  const offset = Math.min(bounds.top - top, Math.max(0, end - bottom));
  if (offset) window.scrollBy({ top: offset, behavior: "instant" });
}

function FollowerCell({ data, eGridCell }: ICellRendererParams<Follower>) {
  const [expanded, setExpanded] = useState(false);
  const id = useId();
  // Keep the same accessible cell name as the desktop Display Name field.
  useLayoutEffect(() => {
    eGridCell.setAttribute("aria-labelledby", id);
    eGridCell.setAttribute("aria-describedby", `${id}-date`);
    return () => {
      eGridCell.removeAttribute("aria-labelledby");
      eGridCell.removeAttribute("aria-describedby");
    };
  }, [eGridCell, id]);

  if (!data) return null;
  return (
    <div className={styles.follower} data-expanded={expanded}>
      <div className={styles.identity}>
        <bdi id={id}>{data.user_name}</bdi>
        <ProfileLink login={data.user_login} />
      </div>
      <div className={styles.metadata}>
        <time id={`${id}-date`} dateTime={data.followed_at}>
          <span className="sr-only">Followed at </span>
          {formatToLocaleString(new Date(data.followed_at))}
        </time>
        <button
          type="button"
          aria-label={`Details for ${data.user_name}`}
          aria-expanded={expanded}
          aria-controls={`${id}-details`}
          onClick={({ currentTarget }) => {
            setExpanded(!expanded);
            requestAnimationFrame(() => revealDetails(currentTarget, id + "-details"));
          }}
        >
          Details <ExpandMoreIcon aria-hidden="true" fontSize="small" />
        </button>
      </div>
      <div id={`${id}-details`} hidden={!expanded}>
        User ID: <bdi>{data.user_id}</bdi>
      </div>
    </div>
  );
}

const sortOptions = [
  ["followed_at", "Oldest first", "Newest first"],
  ["user_name", "Name A–Z", "Name Z–A"],
  ["user_login", "Login A–Z", "Login Z–A"],
  ["user_id", "ID ascending", "ID descending"],
] as const;

function FollowerHeader({ api, displayName }: IHeaderParams<Follower>) {
  // Use the source columns' actual sort state, including a multi-column
  // order carried over from a wider layout, until the user replaces it.
  const sorted = api.getColumnState()
    .filter(({ sort }) => sort)
    .sort((a, b) => (a.sortIndex ?? 0) - (b.sortIndex ?? 0));
  const current = sorted.map(({ colId, sort }) => colId + ":" + sort).join(",");
  return (
    <div className={styles.header}>
      <span>{displayName}</span>
      <label>
        <SortIcon aria-hidden="true" fontSize="small" />
        <select
          aria-label="Sort followers"
          defaultValue={current}
          onChange={({ currentTarget }) => {
            const [colId, order] = currentTarget.value.split(":");
            api.applyColumnState({
              state: colId ? [{ colId, sort: order === "asc" ? "asc" : "desc" }] : [],
              defaultState: { sort: null, sortIndex: null },
            });
          }}
        >
          <option value="">Default order</option>
          {sorted.length > 1 && (
            <option value={current} disabled>
              {sorted.map(({ colId, sort }) =>
                api.getColumn(colId)?.getColDef().headerName + (sort === "asc" ? " ↑" : " ↓")
              ).join(", ")}
            </option>
          )}
          {sortOptions.map(([field, ascending, descending]) => (
            <optgroup key={field} label={api.getColumn(field)?.getColDef().headerName}>
              <option value={field + ":asc"}>{ascending}</option>
              <option value={field + ":desc"}>{descending}</option>
            </optgroup>
          ))}
        </select>
      </label>
    </div>
  );
}

// Keep AG Grid's own page and row navigation. When going back into a
// composite cell, start at its last control instead of skipping both.
export function onFollowerGridKeyDown(event: KeyboardEvent<HTMLDivElement>) {
  if (event.key !== "Tab" || !event.shiftKey) return;
  const { target, currentTarget } = event;
  if (!(target instanceof HTMLElement) ||
      !target.matches('[role="gridcell"], [role="combobox"]')) return;
  requestAnimationFrame(() => {
    const active = document.activeElement;
    if (active !== target && active?.matches('[role="gridcell"]') && currentTarget.contains(active)) {
      active.querySelector("button")?.focus();
    }
  });
}

const compactColumn: ColDef<Follower> = {
  colId: "identity",
  headerName: "Follower",
  initialHide: true,
  autoHeight: true,
  sortable: false,
  resizable: false,
  suppressMovable: true,
  headerComponent: FollowerHeader,
  suppressHeaderKeyboardEvent: ({ event }) => {
    const target = event.target;
    if (!(target instanceof HTMLElement)) return false;
    const inSelect = target instanceof HTMLSelectElement;
    if (event.key !== "Tab") return inSelect;
    if (event.shiftKey !== inSelect) return false;
    const header = target.closest<HTMLElement>('[role="columnheader"]');
    const next = inSelect ? header : header?.querySelector("select");
    if (!next) return false;
    event.preventDefault();
    next.focus();
    return true;
  },
  cellRenderer: FollowerCell,
  // Some browsers skip anchors in native Tab order. Move between the
  // cell, link and button explicitly, then let the grid handle row changes.
  suppressKeyboardEvent: ({ event }) => {
    const target = event.target;
    if (!(target instanceof HTMLElement)) return false;
    if (event.key !== "Tab") {
      return target.matches("a,button") && (event.key === "Enter" || event.key === " ");
    }
    const cell = target.closest<HTMLElement>('[role="gridcell"]');
    if (!cell) return false;
    const stops = [cell, cell.querySelector("a"), cell.querySelector("button")];
    const next = stops[stops.indexOf(target) + (event.shiftKey ? -1 : 1)];
    if (!next) return false;
    event.preventDefault();
    next.focus();
    return true;
  },
};

export const followerColumns: ColDef<Follower>[] = [
  {
    headerName: "Followed At",
    field: "followed_at",
    minWidth: 170,
    cellRenderer: ({ value }: ICellRendererParams) =>
      formatToLocaleString(new Date(value)),
    getQuickFilterText: ({ value }) => formatToLocaleString(new Date(value)),
  },
  { headerName: "Display Name", field: "user_name", minWidth: 150 },
  {
    headerName: "User Name",
    field: "user_login",
    minWidth: 150,
    cellRenderer: ({ value }: ICellRendererParams) => <ProfileLink login={value} />,
  },
  { headerName: "User ID", field: "user_id", minWidth: 110 },
  compactColumn,
];

export function sizeFollowerColumns({ api, clientWidth }: GridSizeChangedEvent) {
  if (!clientWidth) return;
  // Use the space available inside the gutters, including split-screen layouts.
  const compact = clientWidth < 720;
  if (api.getColumn("identity")?.isVisible() !== compact) {
    // Seed the collapsed height before AG Grid measures the new cells.
    // A second height change rebuilds the page-size selector and closes
    // an open menu. Auto height still handles wrapping and disclosure.
    // Two 36px targets, 8px of padding and 2px of cell borders.
    api.setGridOption("rowHeight", compact ? 82 : undefined);
    api.applyColumnState({
      state: [{ colId: "identity", hide: !compact }],
      defaultState: { hide: compact },
    });
  }
  api.sizeColumnsToFit();
}
