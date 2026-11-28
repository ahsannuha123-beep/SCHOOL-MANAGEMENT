import React from 'react';
import {
  Award,
  BarChart3,
  Bell,
  BookMarked,
  BookOpenCheck,
  Briefcase,
  Building2,
  Bus,
  CalendarClock,
  CalendarDays,
  CheckSquare,
  ClipboardCheck,
  Compass,
  FileSpreadsheet,
  FileText,
  FolderLock,
  GraduationCap,
  Landmark,
  Layers,
  LayoutDashboard,
  Library,
  NotebookPen,
  PieChart,
  ScanText,
  Settings,
  ShieldCheck,
  Sparkles,
  Trophy,
  Users,
  Wallet,
  type LucideIcon,
} from 'lucide-react';

const ICON_MAP: Record<string, LucideIcon> = {
  LayoutDashboard,
  GraduationCap,
  BookOpenCheck,
  Briefcase,
  Users,
  Layers,
  Building2,
  BookMarked,
  ClipboardCheck,
  ScanText,
  FileSpreadsheet,
  Award,
  CalendarClock,
  NotebookPen,
  Wallet,
  Library,
  Trophy,
  CalendarDays,
  Bus,
  FolderLock,
  Bell,
  BarChart3,
  ShieldCheck,
  Settings,
  Sparkles,
  Compass,
  FileText,
  Landmark,
  CheckSquare,
  PieChart,
};

interface DynamicIconProps {
  name: string;
  size?: number;
  strokeWidth?: number;
  color?: string;
  className?: string;
}

export const DynamicIcon: React.FC<DynamicIconProps> = ({
  name,
  size = 18,
  strokeWidth = 1.9,
  color,
  className = '',
}) => {
  const IconComp = ICON_MAP[name] || LayoutDashboard;
  return (
    <IconComp
      size={size}
      strokeWidth={strokeWidth}
      style={color && color !== 'inherit' ? { color } : undefined}
      className={className}
    />
  );
};
