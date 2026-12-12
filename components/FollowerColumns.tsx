import { useId, useLayoutEffect, useState } from "react";
import Link from "next/link";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import type {
  ColDef,
  GridSizeChangedEvent,
  ICellRendererParams,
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
          onClick={() => setExpanded(!expanded)}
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

const compactColumn: ColDef<Follower> = {
  colId: "identity",
  headerName: "Follower",
  initialHide: true,
  autoHeight: true,
  sortable: false,
  resizable: false,
  suppressMovable: true,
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
