export type HudControlId =
  | 'joystick'
  | 'fire'
  | 'boost'
  | 'drift'
  | 'special'
  | 'weapon'
  | 'ride'
  | 'phone'
  | 'radio'
  | 'horn'
  | 'map'
  | 'outfit'
  | 'mission'
  | 'shop'
  | 'mute'
  | 'pause';

export interface HudControlPlacement {
  dx: number;
  dy: number;
  scale: number;
}

export type HudLayout = Record<HudControlId, HudControlPlacement>;

export const HUD_LAYOUT_STORAGE_KEY = 'desi_gangster_hud_layout_v2';

export const HUD_CONTROL_LABELS: Record<HudControlId, string> = {
  joystick: 'JOYSTICK',
  fire: 'FIRE',
  boost: 'JUMP / BOOST',
  drift: 'DRIFT',
  special: 'SLOW-MO',
  weapon: 'WEAPONS',
  ride: 'RIDE / EXIT',
  phone: 'PHONE',
  radio: 'FM',
  horn: 'HORN',
  map: 'RADAR / MAP',
  outfit: 'OUTFIT',
  mission: 'MISSION',
  shop: 'SHOP',
  mute: 'SOUND',
  pause: 'PAUSE',
};

export const HUD_CONTROL_IDS: HudControlId[] = [
  'joystick',
  'fire',
  'boost',
  'drift',
  'special',
  'weapon',
  'ride',
  'phone',
  'radio',
  'horn',
  'map',
  'outfit',
  'mission',
  'shop',
  'mute',
  'pause',
];

export const MIN_HUD_SCALE = 0.6;
export const MAX_HUD_SCALE = 1.6;

export function createDefaultHudLayout(): HudLayout {
  return {
    joystick: { dx: 0, dy: 0, scale: 1 },
    fire: { dx: 0, dy: 0, scale: 1 },
    boost: { dx: 0, dy: 0, scale: 1 },
    drift: { dx: 0, dy: 0, scale: 1 },
    special: { dx: 0, dy: 0, scale: 1 },
    weapon: { dx: 0, dy: 0, scale: 1 },
    ride: { dx: 0, dy: 0, scale: 1 },
    phone: { dx: 0, dy: 0, scale: 1 },
    radio: { dx: 0, dy: 0, scale: 1 },
    horn: { dx: 0, dy: 0, scale: 1 },
    map: { dx: 0, dy: 0, scale: 1 },
    outfit: { dx: 0, dy: 0, scale: 1 },
    mission: { dx: 0, dy: 0, scale: 1 },
    shop: { dx: 0, dy: 0, scale: 1 },
    mute: { dx: 0, dy: 0, scale: 1 },
    pause: { dx: 0, dy: 0, scale: 1 },
  };
}

export function clampPlacement(p: Partial<HudControlPlacement> | undefined): HudControlPlacement {
  const rawDx = typeof p?.dx === 'number' && Number.isFinite(p.dx) ? p.dx : 0;
  const rawDy = typeof p?.dy === 'number' && Number.isFinite(p.dy) ? p.dy : 0;
  const rawScale = typeof p?.scale === 'number' && Number.isFinite(p.scale) ? p.scale : 1;
  return {
    dx: Math.round(Math.max(-640, Math.min(640, rawDx))),
    dy: Math.round(Math.max(-420, Math.min(420, rawDy))),
    scale: Number(Math.max(MIN_HUD_SCALE, Math.min(MAX_HUD_SCALE, rawScale)).toFixed(2)),
  };
}

export function loadHudLayout(): HudLayout {
  const defaults = createDefaultHudLayout();
  try {
    const raw = window.localStorage.getItem(HUD_LAYOUT_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<
      Record<HudControlId | 'radioHorn', Partial<HudControlPlacement>>
    >;
    const out = createDefaultHudLayout();
    for (const id of HUD_CONTROL_IDS) {
      if (parsed[id]) {
        out[id] = clampPlacement(parsed[id]);
      }
    }
    if (parsed.radioHorn) {
      if (!parsed.radio) out.radio = clampPlacement(parsed.radioHorn);
      if (!parsed.horn) out.horn = clampPlacement(parsed.radioHorn);
    }
    return out;
  } catch {
    return defaults;
  }
}

export function saveHudLayout(layout: HudLayout): void {
  try {
    window.localStorage.setItem(HUD_LAYOUT_STORAGE_KEY, JSON.stringify(layout));
  } catch {
    // Ignore restricted WebView storage errors
  }
}

export function resetHudLayout(): HudLayout {
  const defaults = createDefaultHudLayout();
  saveHudLayout(defaults);
  return defaults;
}
