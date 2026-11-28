import React, { useState } from 'react';
import { Check, Eye, Palette, RotateCcw, Save } from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import {
  AVAILABLE_ICON_OPTIONS,
  DEFAULT_NAV_ICONS,
  DEFAULT_THEME_SETTINGS,
  THEME_PRESETS,
} from '../lib/themes';
import { NavSectionId, SCHOOL_ID, ThemeColors, ThemeSettings } from '../types/school';
import { NAV_ITEMS } from '../components/AppShell';
import { DynamicIcon } from '../components/DynamicIcon';

const COLOR_FIELDS: Array<{ key: keyof ThemeColors; label: string }> = [
  { key: 'primary', label: 'Primary Colour' },
  { key: 'secondary', label: 'Secondary Colour' },
  { key: 'accent', label: 'Accent Colour' },
  { key: 'sidebarBg', label: 'Sidebar Background' },
  { key: 'sidebarText', label: 'Sidebar Text' },
  { key: 'activeNav', label: 'Active Navigation' },
  { key: 'pageBg', label: 'Page Background' },
  { key: 'cardBg', label: 'Card Background' },
  { key: 'headingText', label: 'Heading Text' },
  { key: 'bodyText', label: 'Body Text' },
  { key: 'borderColor', label: 'Border Colour' },
  { key: 'buttonColor', label: 'Button Colour' },
  { key: 'success', label: 'Success Colour' },
  { key: 'warning', label: 'Warning Colour' },
  { key: 'error', label: 'Error Colour' },
];

const FONT_OPTIONS = [
  { label: 'Outfit', value: "'Outfit', sans-serif" },
  { label: 'Plus Jakarta Sans', value: "'Plus Jakarta Sans', sans-serif" },
  { label: 'Manrope', value: "'Manrope', sans-serif" },
  { label: 'DM Sans', value: "'DM Sans', sans-serif" },
  { label: 'Playfair Display (Serif)', value: "'Playfair Display', serif" },
];

export const AppearanceStudio: React.FC = () => {
  const { themeSettings, setLocalThemePreview, saveRecord, logAudit, notify } = useApp();
  const [draft, setDraft] = useState<ThemeSettings>(() => JSON.parse(JSON.stringify(themeSettings)));
  const [selectedNavForIcon, setSelectedNavForIcon] = useState<NavSectionId>('dashboard');
  const [saving, setSaving] = useState(false);

  const updateDraft = (next: ThemeSettings, liveApply = true) => {
    setDraft(next);
    if (liveApply) {
      setLocalThemePreview(next);
    }
  };

  const handleSelectPreset = (name: string) => {
    if (name === 'Custom Theme') {
      updateDraft({ ...draft, presetName: 'Custom Theme' });
      return;
    }
    const presetColors = THEME_PRESETS[name];
    if (presetColors) {
      updateDraft({
        ...draft,
        presetName: name,
        colors: { ...presetColors },
      });
    }
  };

  const handleColorChange = (key: keyof ThemeColors, val: string) => {
    updateDraft({
      ...draft,
      presetName: 'Custom Theme',
      colors: { ...draft.colors, [key]: val },
    });
  };

  const handleApplyOnly = () => {
    setLocalThemePreview(draft);
    notify('Appearance preview applied locally', 'info');
  };

  const handleSaveTheme = async () => {
    setSaving(true);
    try {
      const payload: ThemeSettings = {
        ...draft,
        schoolId: SCHOOL_ID,
        updatedAt: new Date().toISOString(),
      };
      await saveRecord('theme_settings', 'active', payload as unknown as Record<string, unknown>);
      setLocalThemePreview(payload);
      await logAudit('UPDATE_THEME', 'Settings', 'theme_settings/active', `Saved theme preset: ${payload.presetName} (${payload.mode})`);
      notify('Appearance theme saved persistently for the school', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to save theme', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleResetToSaved = () => {
    setDraft(JSON.parse(JSON.stringify(themeSettings)));
    setLocalThemePreview(themeSettings);
    notify('Reset to last active theme', 'info');
  };

  const handleRestoreDefault = () => {
    const def = JSON.parse(JSON.stringify(DEFAULT_THEME_SETTINGS)) as ThemeSettings;
    setDraft(def);
    setLocalThemePreview(def);
    notify('Restored official Al-Furkhan school branding theme', 'info');
  };

  return (
    <div className="space-y-6">
      {/* Action Bar */}
      <div className="af-card border border-[var(--af-border)] p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Palette size={18} style={{ color: 'var(--af-accent)' }} />
          <div>
            <h3 className="text-sm font-semibold text-[var(--af-heading)]">
              Appearance Customization Studio
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Customize colours, themes, Lucide navigation icons, sidebar, typography, and layout live.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleApplyOnly}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-[var(--af-border)] hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <Eye size={14} />
            <span>Preview</span>
          </button>
          <button
            type="button"
            onClick={handleApplyOnly}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-[var(--af-border)] hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <Check size={14} />
            <span>Apply Changes</span>
          </button>
          <button
            type="button"
            onClick={handleResetToSaved}
            className="px-3 py-1.5 text-xs font-medium rounded-lg border border-[var(--af-border)] hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            Reset Theme
          </button>
          <button
            type="button"
            onClick={handleRestoreDefault}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-[var(--af-border)] hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <RotateCcw size={13} />
            <span>Restore Official Theme</span>
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={handleSaveTheme}
            className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-medium text-white rounded-lg cursor-pointer disabled:opacity-60"
            style={{ backgroundColor: 'var(--af-primary)' }}
          >
            <Save size={14} />
            <span>{saving ? 'Saving...' : 'Save Theme'}</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        {/* Controls Column (2 cols) */}
        <div className="xl:col-span-2 space-y-6">
          {/* 1. Preset Themes & Light/Dark Mode */}
          <div className="af-card border border-[var(--af-border)] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h4 className="text-sm font-semibold text-[var(--af-heading)]">Preset Themes & Mode</h4>
              <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
                {(['light', 'dark', 'system'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => updateDraft({ ...draft, mode: m })}
                    className={`px-3 py-1 text-xs font-medium rounded-md capitalize cursor-pointer transition-colors ${
                      draft.mode === m
                        ? 'bg-white dark:bg-slate-900 text-[var(--af-heading)] shadow-sm'
                        : 'text-slate-500 hover:text-[var(--af-heading)]'
                    }`}
                  >
                    {m === 'system' ? 'System Default' : `${m} Mode`}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {[...Object.keys(THEME_PRESETS), 'Custom Theme'].map((name) => {
                const active = draft.presetName === name;
                const swatch = THEME_PRESETS[name] || draft.colors;
                return (
                  <button
                    key={name}
                    type="button"
                    onClick={() => handleSelectPreset(name)}
                    className={`p-3 rounded-lg border text-left transition-all cursor-pointer ${
                      active
                        ? 'border-[var(--af-primary)] ring-1 ring-[var(--af-primary)]'
                        : 'border-[var(--af-border)] hover:border-slate-400'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 mb-2">
                      <span className="w-4 h-4 rounded-full" style={{ backgroundColor: swatch.primary }} />
                      <span className="w-4 h-4 rounded-full" style={{ backgroundColor: swatch.accent }} />
                      <span className="w-4 h-4 rounded-full border border-slate-300" style={{ backgroundColor: swatch.pageBg }} />
                    </div>
                    <div className="text-xs font-medium text-[var(--af-heading)] truncate">{name}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. 15 Individual Colour Pickers */}
          <div className="af-card border border-[var(--af-border)] p-5 space-y-4">
            <h4 className="text-sm font-semibold text-[var(--af-heading)]">Colour Palette Tokens</h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
              {COLOR_FIELDS.map((cf) => (
                <label
                  key={cf.key}
                  className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg border border-[var(--af-border)] text-xs"
                >
                  <span className="truncate font-medium">{cf.label}</span>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="font-mono text-[11px] opacity-75">{draft.colors[cf.key]}</span>
                    <input
                      type="color"
                      value={draft.colors[cf.key]}
                      onChange={(e) => handleColorChange(cf.key, e.target.value)}
                      className="w-7 h-7 rounded cursor-pointer border-0 bg-transparent p-0"
                    />
                  </div>
                </label>
              ))}
            </div>
          </div>

          {/* 3. Sidebar, Layout & Typography */}
          <div className="af-card border border-[var(--af-border)] p-5 space-y-5">
            <h4 className="text-sm font-semibold text-[var(--af-heading)]">
              Sidebar, Layout & Typography
            </h4>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
              <div>
                <label className="block font-medium mb-1.5">Sidebar Mode</label>
                <select
                  value={draft.sidebarMode}
                  onChange={(e) =>
                    updateDraft({ ...draft, sidebarMode: e.target.value as ThemeSettings['sidebarMode'] })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)]"
                >
                  <option value="expanded">Expanded Sidebar</option>
                  <option value="collapsed">Collapsed Sidebar</option>
                  <option value="icon-only">Icon-only Sidebar</option>
                </select>
              </div>

              <div>
                <label className="block font-medium mb-1.5">Sidebar Style</label>
                <select
                  value={draft.sidebarStyle}
                  onChange={(e) =>
                    updateDraft({ ...draft, sidebarStyle: e.target.value as ThemeSettings['sidebarStyle'] })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)]"
                >
                  <option value="solid">Solid</option>
                  <option value="tinted">Deep Tinted</option>
                  <option value="bordered">Minimal Bordered</option>
                </select>
              </div>

              <div>
                <label className="block font-medium mb-1.5">Layout Density</label>
                <select
                  value={draft.density}
                  onChange={(e) =>
                    updateDraft({ ...draft, density: e.target.value as ThemeSettings['density'] })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)]"
                >
                  <option value="compact">Compact</option>
                  <option value="comfortable">Comfortable</option>
                  <option value="spacious">Spacious</option>
                </select>
              </div>

              <div>
                <label className="block font-medium mb-1.5">Card Style</label>
                <select
                  value={draft.cardStyle}
                  onChange={(e) =>
                    updateDraft({ ...draft, cardStyle: e.target.value as ThemeSettings['cardStyle'] })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)]"
                >
                  <option value="rounded">Rounded Cards</option>
                  <option value="square">Square Cards</option>
                  <option value="shadow">Shadow Cards</option>
                  <option value="minimal">Minimal Cards</option>
                </select>
              </div>

              <div>
                <label className="block font-medium mb-1.5">
                  Border Radius ({draft.borderRadius}px)
                </label>
                <input
                  type="range"
                  min={0}
                  max={20}
                  value={draft.borderRadius}
                  onChange={(e) => updateDraft({ ...draft, borderRadius: Number(e.target.value) })}
                  className="w-full accent-[var(--af-primary)]"
                />
              </div>

              <div>
                <label className="block font-medium mb-1.5">Dashboard Chart Style</label>
                <select
                  value={draft.chartStyle}
                  onChange={(e) =>
                    updateDraft({ ...draft, chartStyle: e.target.value as ThemeSettings['chartStyle'] })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)]"
                >
                  <option value="bar">Bar Columns</option>
                  <option value="line">Trend Line</option>
                  <option value="minimal">Minimal Bars</option>
                </select>
              </div>

              <div>
                <label className="block font-medium mb-1.5">Heading Font Family</label>
                <select
                  value={draft.fontHeading}
                  onChange={(e) => updateDraft({ ...draft, fontHeading: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)]"
                >
                  {FONT_OPTIONS.map((f) => (
                    <option key={f.value} value={f.value}>
                      {f.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-medium mb-1.5">Body Font Family</label>
                <select
                  value={draft.fontBody}
                  onChange={(e) => updateDraft({ ...draft, fontBody: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)]"
                >
                  {FONT_OPTIONS.map((f) => (
                    <option key={f.value} value={f.value}>
                      {f.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-medium mb-1.5">Body Text Size</label>
                <select
                  value={draft.bodySize}
                  onChange={(e) =>
                    updateDraft({ ...draft, bodySize: e.target.value as ThemeSettings['bodySize'] })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)]"
                >
                  <option value="sm">Small (13px)</option>
                  <option value="md">Standard (14px)</option>
                  <option value="lg">Large (15.5px)</option>
                </select>
              </div>
            </div>
          </div>

          {/* 4. Lucide Icon Customization */}
          <div className="af-card border border-[var(--af-border)] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-sm font-semibold text-[var(--af-heading)]">
                Navigation Icon Customization
              </h4>
              <button
                type="button"
                onClick={() =>
                  updateDraft({
                    ...draft,
                    navIcons: { ...DEFAULT_NAV_ICONS },
                    iconSize: 'md',
                    iconStyle: 'regular',
                    iconColor: 'inherit',
                  })
                }
                className="text-xs font-semibold cursor-pointer"
                style={{ color: 'var(--af-accent)' }}
              >
                Restore Default Icons
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div>
                <label className="block font-medium mb-1">Icon Size</label>
                <select
                  value={draft.iconSize}
                  onChange={(e) =>
                    updateDraft({ ...draft, iconSize: e.target.value as ThemeSettings['iconSize'] })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)]"
                >
                  <option value="sm">Compact (16px)</option>
                  <option value="md">Standard (18px)</option>
                  <option value="lg">Large (20px)</option>
                </select>
              </div>
              <div>
                <label className="block font-medium mb-1">Icon Stroke Style</label>
                <select
                  value={draft.iconStyle}
                  onChange={(e) =>
                    updateDraft({ ...draft, iconStyle: e.target.value as ThemeSettings['iconStyle'] })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)]"
                >
                  <option value="thin">Thin Outline</option>
                  <option value="regular">Regular</option>
                  <option value="bold">Bold Stroke</option>
                </select>
              </div>
              <div>
                <label className="block font-medium mb-1">Select Navigation Item</label>
                <select
                  value={selectedNavForIcon}
                  onChange={(e) => setSelectedNavForIcon(e.target.value as NavSectionId)}
                  className="w-full px-3 py-2 rounded-lg border border-[var(--af-border)] bg-[var(--af-card-bg)]"
                >
                  {NAV_ITEMS.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-6 sm:grid-cols-10 gap-2 pt-1">
              {AVAILABLE_ICON_OPTIONS.map((iconName) => {
                const isSelected =
                  (draft.navIcons?.[selectedNavForIcon] || DEFAULT_NAV_ICONS[selectedNavForIcon]) ===
                  iconName;
                return (
                  <button
                    key={iconName}
                    type="button"
                    title={iconName}
                    onClick={() =>
                      updateDraft({
                        ...draft,
                        navIcons: { ...draft.navIcons, [selectedNavForIcon]: iconName },
                      })
                    }
                    className={`p-2.5 rounded-lg border flex items-center justify-center cursor-pointer transition-colors ${
                      isSelected
                        ? 'border-[var(--af-primary)] bg-slate-100 dark:bg-slate-800'
                        : 'border-[var(--af-border)] hover:border-slate-400'
                    }`}
                  >
                    <DynamicIcon name={iconName} size={18} />
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Live Preview Panel */}
        <div className="space-y-4">
          <div className="af-card border border-[var(--af-border)] p-5 sticky top-20 space-y-4">
            <h4 className="text-sm font-semibold text-[var(--af-heading)]">Live Theme Preview</h4>
            <div
              className="rounded-xl overflow-hidden border"
              style={{
                backgroundColor: draft.colors.pageBg,
                borderColor: draft.colors.borderColor,
              }}
            >
              <div className="flex h-64">
                <div
                  className="w-24 p-2.5 flex flex-col gap-1.5 text-[11px]"
                  style={{
                    backgroundColor: draft.colors.sidebarBg,
                    color: draft.colors.sidebarText,
                  }}
                >
                  <div className="font-semibold truncate pb-1 border-b border-white/10">
                    Al-Furkhan
                  </div>
                  <div
                    className="px-2 py-1 rounded text-white flex items-center gap-1.5"
                    style={{ backgroundColor: draft.colors.activeNav }}
                  >
                    <DynamicIcon name={draft.navIcons?.dashboard || 'LayoutDashboard'} size={12} />
                    <span>Home</span>
                  </div>
                  <div className="px-2 py-1 opacity-80 flex items-center gap-1.5">
                    <DynamicIcon name={draft.navIcons?.students || 'GraduationCap'} size={12} />
                    <span>Students</span>
                  </div>
                  <div className="px-2 py-1 opacity-80 flex items-center gap-1.5">
                    <DynamicIcon name={draft.navIcons?.scanner || 'ScanText'} size={12} />
                    <span>Scanner</span>
                  </div>
                </div>

                <div className="flex-1 p-3 space-y-2.5 overflow-hidden">
                  <div
                    className="p-2.5 border"
                    style={{
                      backgroundColor: draft.colors.cardBg,
                      borderColor: draft.colors.borderColor,
                      borderRadius: `${draft.borderRadius}px`,
                    }}
                  >
                    <div
                      className="text-xs font-semibold"
                      style={{ color: draft.colors.headingText, fontFamily: draft.fontHeading }}
                    >
                      Term 1 Performance
                    </div>
                    <div
                      className="text-[11px] mt-0.5"
                      style={{ color: draft.colors.bodyText, fontFamily: draft.fontBody }}
                    >
                      Grade 10-A average increased to 78.4%.
                    </div>
                    <div className="flex items-center gap-2 mt-2.5">
                      <span
                        className="px-2.5 py-1 text-[10px] font-medium text-white rounded"
                        style={{ backgroundColor: draft.colors.buttonColor }}
                      >
                        Primary CTA
                      </span>
                      <span
                        className="px-2 py-1 text-[10px] font-medium rounded"
                        style={{ color: draft.colors.success }}
                      >
                        Verified
                      </span>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div
                      className="p-2 border"
                      style={{
                        backgroundColor: draft.colors.cardBg,
                        borderColor: draft.colors.borderColor,
                        borderRadius: `${draft.borderRadius}px`,
                      }}
                    >
                      <div className="text-[10px] opacity-70" style={{ color: draft.colors.bodyText }}>
                        Attendance
                      </div>
                      <div className="text-sm font-semibold tabular-nums" style={{ color: draft.colors.secondary }}>
                        94.2%
                      </div>
                    </div>
                    <div
                      className="p-2 border"
                      style={{
                        backgroundColor: draft.colors.cardBg,
                        borderColor: draft.colors.borderColor,
                        borderRadius: `${draft.borderRadius}px`,
                      }}
                    >
                      <div className="text-[10px] opacity-70" style={{ color: draft.colors.bodyText }}>
                        Honor Roll
                      </div>
                      <div className="text-sm font-semibold tabular-nums" style={{ color: draft.colors.accent }}>
                        18 Students
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
              Active Preset: <strong className="text-[var(--af-heading)]">{draft.presetName}</strong> · Click{' '}
              <strong>Save Theme</strong> to persist these settings across all school administrator sessions.
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
