/**
 * Neo's icons under the names its source used (aia-neo-shadcn), each one
 * from the AIA icon library. The ones the library doesn't have yet are
 * Lucide geometry at the library stroke, marked "pending export" there.
 */
import * as React from "react"

export {
  ArrowDownIcon as ArrowDown,
  ArrowRightIcon as ArrowRight,
  ArrowUpIcon as ArrowUp,
  ArrowUpRightIcon as ArrowUpRight,
  BanIcon as Ban,
  CheckIcon as Check,
  ChevronDownIcon as ChevronDown,
  ChevronLeftIcon as ChevronLeft,
  ChevronRightIcon as ChevronRight,
  CircleAlertIcon as CircleAlert,
  CirclePauseIcon as CirclePause,
  ClipboardListIcon as ClipboardList,
  CloudUploadIcon as CloudUpload,
  CopyIcon as Copy,
  CornerDownLeftIcon as CornerDownLeft,
  CrosshairIcon as Crosshair,
  DownloadIcon as Download,
  EllipsisIcon as Ellipsis,
  FileSearchIcon as FileSearch,
  FileTextIcon as FileText,
  HandIcon as Hand,
  HistoryIcon as History,
  HourglassIcon as Hourglass,
  LockIcon as Lock,
  MaximizeIcon as Maximize,
  MessageCircleIcon as MessageCircle,
  MinimizeIcon as Minimize,
  PackageCheckIcon as PackageCheck,
  PanelLeftCloseIcon as PanelLeftClose,
  PanelLeftOpenIcon as PanelLeftOpen,
  PaperclipIcon as Paperclip,
  PauseIcon as Pause,
  PencilIcon as Pencil,
  PlayIcon as Play,
  PlusIcon as Plus,
  ReceiptIcon as Receipt,
  RotateCcwIcon as RotateCcw,
  SearchIcon as Search,
  ShieldCheckIcon as ShieldCheck,
  ShoppingCartIcon as ShoppingCart,
  SlashIcon as Slash,
  SquareIcon as Square,
  SquarePenIcon as SquarePen,
  StarIcon as Star,
  ThumbsDownIcon as ThumbsDown,
  ThumbsUpIcon as ThumbsUp,
  Trash2Icon as Trash2,
  TruckIcon as Truck,
  Undo2Icon as Undo2,
  UploadIcon as Upload,
  XIcon as X,
} from "@/components/icons"

/**
 * Neo's mark: the N, white on the brand blue in the mark's square and bare
 * elsewhere. Drawn at its own heavy stroke, so it isn't a library icon.
 */
export function NeoStar({
  className,
  ...props
}: React.SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={3.4}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <path d="M5 19V6.2C5 4.9 5.8 4.6 6.6 5.6L17.4 18.4C18.2 19.4 19 19.1 19 17.8V5" />
    </svg>
  )
}

/** Neo's Chat tab: a speech bubble holding the N. */
export function NeoChat({
  className,
  ...props
}: React.SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <path d="M6.5 4h11A3.5 3.5 0 0 1 21 7.5v6a3.5 3.5 0 0 1-3.5 3.5h-7L6.5 20.5V17A3.5 3.5 0 0 1 3 13.5v-6A3.5 3.5 0 0 1 6.5 4z" />
      <path d="M9 14V8L15 14V8" strokeWidth={1.7} />
    </svg>
  )
}
