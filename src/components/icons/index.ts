import { createIcon } from "./AppIcon";

export {
    AppIcon,
    createIcon,
    type AppIconBaseProps,
    type AppIconComponent,
    type AppIconProps,
} from "./AppIcon";
export { MATERIAL_ICON_PATHS, type MaterialIconName } from "./icon-paths";

// Navigation & Chrome
export const Menu = createIcon("menu", "Menu");
export const Home = createIcon("home", "Home");
export const LayoutDashboard = createIcon("space_dashboard", "LayoutDashboard");
export const Layout = createIcon("space_dashboard", "Layout");
export const LayoutGrid = createIcon("grid_view", "LayoutGrid");
export const List = createIcon("format_list_bulleted", "List");
export const Columns3 = createIcon("view_column", "Columns3");
export const Sidebar = createIcon("view_sidebar", "Sidebar");
export const PanelRightClose = createIcon("chevron_right", "PanelRightClose");
export const PanelRightOpen = createIcon("chevron_left", "PanelRightOpen");
export const ExternalLink = createIcon("open_in_new", "ExternalLink");
export const LogIn = createIcon("login", "LogIn");
export const LogOut = createIcon("logout", "LogOut");
export const MoreHorizontal = createIcon("more_horiz", "MoreHorizontal");
export const GripVertical = createIcon("drag_indicator", "GripVertical");

// Arrows & Chevrons
export const ArrowDown = createIcon("arrow_downward", "ArrowDown");
export const ArrowDownRight = createIcon("south_east", "ArrowDownRight");
export const ArrowDownToLine = createIcon("download", "ArrowDownToLine");
export const ArrowLeft = createIcon("arrow_back", "ArrowLeft");
export const ArrowRight = createIcon("arrow_forward", "ArrowRight");
export const ArrowUp = createIcon("arrow_upward", "ArrowUp");
export const ArrowUpDown = createIcon("swap_vert", "ArrowUpDown");
export const ArrowUpRight = createIcon("north_east", "ArrowUpRight");
export const ChevronDown = createIcon("keyboard_arrow_down", "ChevronDown");
export const ChevronLeft = createIcon("chevron_left", "ChevronLeft");
export const ChevronRight = createIcon("chevron_right", "ChevronRight");
export const ChevronUp = createIcon("keyboard_arrow_up", "ChevronUp");
export const ChevronsUpDown = createIcon("unfold_more", "ChevronsUpDown");
export const Move = createIcon("open_with", "Move");
export const MoveDown = createIcon("arrow_downward", "MoveDown");
export const MoveUp = createIcon("arrow_upward", "MoveUp");
export const Undo2 = createIcon("undo", "Undo2");
export const Redo2 = createIcon("redo", "Redo2");
export const RotateCcw = createIcon("replay", "RotateCcw");
export const RotateCw = createIcon("refresh", "RotateCw");
export const RefreshCw = createIcon("refresh", "RefreshCw");

// Actions & Controls
export const Plus = createIcon("add", "Plus");
export const Minus = createIcon("remove", "Minus");
export const X = createIcon("close", "X");
export const XCircle = createIcon("cancel", "XCircle");
export const Check = createIcon("check", "Check");
export const CheckCheck = createIcon("done_all", "CheckCheck");
export const CheckCircle = createIcon("check_circle", "CheckCircle");
export const CheckCircle2 = createIcon("check_circle", "CheckCircle2");
export const CircleIcon = createIcon("circle", "CircleIcon");
export const Search = createIcon("search", "Search");
export const Filter = createIcon("filter_list", "Filter");
export const ListFilter = createIcon("filter_list", "ListFilter");
export const Sliders = createIcon("tune", "Sliders");
export const SlidersHorizontal = createIcon("tune", "SlidersHorizontal");
export const Edit = createIcon("edit_note", "Edit");
export const Edit3 = createIcon("edit", "Edit3");
export const Pencil = createIcon("edit", "Pencil");
export const Trash2 = createIcon("delete_outline", "Trash2");
export const Save = createIcon("save", "Save");
export const Copy = createIcon("content_copy", "Copy");
export const Share2 = createIcon("share", "Share2");
export const Download = createIcon("download", "Download");
export const Upload = createIcon("upload", "Upload");
export const CloudDownload = createIcon("cloud_download", "CloudDownload");
export const CloudUpload = createIcon("cloud_upload", "CloudUpload");
export const Eye = createIcon("visibility", "Eye");
export const EyeOff = createIcon("visibility_off", "EyeOff");
export const Maximize2 = createIcon("open_in_full", "Maximize2");
export const Minimize2 = createIcon("close_fullscreen", "Minimize2");
export const ZoomIn = createIcon("zoom_in", "ZoomIn");
export const Printer = createIcon("print", "Printer");
export const Send = createIcon("send", "Send");
export const Link = createIcon("link", "Link");
export const Unlink = createIcon("link_off", "Unlink");
export const Settings = createIcon("settings", "Settings");
export const Loader = createIcon("autorenew", "Loader");
export const Loader2 = createIcon("autorenew", "Loader2");
export const LoaderCircle = createIcon("autorenew", "LoaderCircle");

// Travel, Logistics & Places
export const Plane = createIcon("flight", "Plane");
export const Hotel = createIcon("hotel", "Hotel");
export const Car = createIcon("directions_car", "Car");
export const Bus = createIcon("directions_bus", "Bus");
export const Train = createIcon("train", "Train");
export const Ship = createIcon("directions_boat", "Ship");
export const Map = createIcon("map", "Map");
export const MapPin = createIcon("location_on", "MapPin");
export const Compass = createIcon("explore", "Compass");
export const Navigation = createIcon("near_me", "Navigation");
export const Globe = createIcon("language", "Globe");
export const Mountain = createIcon("landscape", "Mountain");
export const Palmtree = createIcon("beach_access", "Palmtree");
export const Backpack = createIcon("backpack", "Backpack");
export const Utensils = createIcon("restaurant", "Utensils");
export const Ticket = createIcon("confirmation_number", "Ticket");
export const Building2 = createIcon("apartment", "Building2");

// Users, Comms & Auth
export const User = createIcon("person", "User");
export const UserCircle = createIcon("account_circle", "UserCircle");
export const UserPlus = createIcon("person_add", "UserPlus");
export const Users = createIcon("group", "Users");
export const PersonOff = createIcon("person_off", "PersonOff");
export const Mail = createIcon("mail", "Mail");
export const Phone = createIcon("phone", "Phone");
export const PhoneCall = createIcon("phone_in_talk", "PhoneCall");
export const Inbox = createIcon("inbox", "Inbox");
export const MessageCircle = createIcon("chat_bubble_outline", "MessageCircle");
export const MessageCirclePlus = createIcon("add_comment", "MessageCirclePlus");
export const MessageSquare = createIcon("chat", "MessageSquare");
export const AtSign = createIcon("alternate_email", "AtSign");
export const BellRing = createIcon("notifications_active", "BellRing");
export const Lock = createIcon("lock", "Lock");
export const LockKeyhole = createIcon("lock", "LockKeyhole");
export const Key = createIcon("vpn_key", "Key");
export const Shield = createIcon("shield", "Shield");
export const ShieldAlert = createIcon("gpp_maybe", "ShieldAlert");
export const ShieldCheck = createIcon("verified_user", "ShieldCheck");
export const Fingerprint = createIcon("fingerprint", "Fingerprint");

// Dates & Time
export const Calendar = createIcon("calendar_today", "Calendar");
export const CalendarDays = createIcon("date_range", "CalendarDays");
export const Clock = createIcon("schedule", "Clock");
export const Timer = createIcon("timer", "Timer");
export const History = createIcon("history", "History");

// Finance, Analytics & Files
export const DollarSign = createIcon("attach_money", "DollarSign");
export const Coins = createIcon("paid", "Coins");
export const CreditCard = createIcon("credit_card", "CreditCard");
export const Wallet = createIcon("account_balance_wallet", "Wallet");
export const Receipt = createIcon("receipt_long", "Receipt");
export const Percent = createIcon("percent", "Percent");
export const Calculator = createIcon("calculate", "Calculator");
export const TrendingUp = createIcon("trending_up", "TrendingUp");
export const BarChart3 = createIcon("bar_chart", "BarChart3");
export const PieChart = createIcon("pie_chart", "PieChart");
export const Activity = createIcon("show_chart", "Activity");
export const File = createIcon("insert_drive_file", "File");
export const FileIcon = createIcon("insert_drive_file", "FileIcon");
export const FileText = createIcon("description", "FileText");
export const FileCheck = createIcon("task", "FileCheck");
export const FileSpreadsheet = createIcon("table_chart", "FileSpreadsheet");
export const FileStack = createIcon("library_books", "FileStack");
export const FileX2 = createIcon("note_add", "FileX2");
export const ScrollText = createIcon("article", "ScrollText");
export const ClipboardList = createIcon("assignment", "ClipboardList");
export const StickyNote = createIcon("sticky_note_2", "StickyNote");
export const FolderArchive = createIcon("folder_zip", "FolderArchive");
export const FolderPlus = createIcon("create_new_folder", "FolderPlus");
export const Archive = createIcon("archive", "Archive");

// Misc UI, AI & System
export const Sparkles = createIcon("auto_awesome", "Sparkles");
export const Zap = createIcon("bolt", "Zap");
export const Rocket = createIcon("rocket_launch", "Rocket");
export const BrainCircuit = createIcon("psychology", "BrainCircuit");
export const Cpu = createIcon("memory", "Cpu");
export const Workflow = createIcon("account_tree", "Workflow");
export const Database = createIcon("storage", "Database");
export const HardDrive = createIcon("dns", "HardDrive");
export const Server = createIcon("dns", "Server");
export const Cloud = createIcon("cloud", "Cloud");
export const Layers = createIcon("layers", "Layers");
export const BoxSelect = createIcon("select_all", "BoxSelect");
export const TextCursorInput = createIcon("text_fields", "TextCursorInput");
export const Bold = createIcon("format_bold", "Bold");
export const Italic = createIcon("format_italic", "Italic");
export const ListChecks = createIcon("checklist", "ListChecks");
export const Bookmark = createIcon("bookmark", "Bookmark");
export const Tag = createIcon("local_offer", "Tag");
export const Hash = createIcon("tag", "Hash");
export const Heart = createIcon("favorite_border", "Heart");
export const Star = createIcon("star_border", "Star");
export const Award = createIcon("emoji_events", "Award");
export const Briefcase = createIcon("work", "Briefcase");
export const Target = createIcon("track_changes", "Target");
export const Scale = createIcon("balance", "Scale");
export const Orbit = createIcon("public", "Orbit");
export const Image = createIcon("photo", "Image");
export const Camera = createIcon("photo_camera", "Camera");
export const Sun = createIcon("light_mode", "Sun");
export const Moon = createIcon("dark_mode", "Moon");
export const Info = createIcon("info", "Info");
export const AlertCircle = createIcon("error_outline", "AlertCircle");
export const AlertTriangle = createIcon("warning", "AlertTriangle");
export const Ban = createIcon("block", "Ban");
export const LifeBuoy = createIcon("support", "LifeBuoy");

// Social Brand Icons (Footer)
export const Github = createIcon("github", "Github");
export const Instagram = createIcon("instagram", "Instagram");
export const Twitter = createIcon("twitter", "Twitter");
