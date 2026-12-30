import {
  AirportZone,
  BenchProp,
  Building,
  CityMapData,
  FuelBarrel,
  LakeZone,
  RoadLine,
  SpeedBreaker,
  StadiumZone,
  StuntRamp,
  TreeProp,
  Vec2,
  ZoneLabel,
} from './types';

export const WORLD_SIZE = 10400;
export const ROAD_WIDTH = 170;
export const SIDEWALK_WIDTH = 28;

// 6 core city avenues + 4 expanded highway ring avenues (4x larger open world!)
export const ROAD_CENTERS = [360, 1220, 2080, 2940, 3800, 4640, 5880, 7120, 8460, 9760];

function blockBounds(col: number, row: number): { x: number; y: number; w: number; h: number } {
  const pad = ROAD_WIDTH / 2 + SIDEWALK_WIDTH;
  const x = ROAD_CENTERS[col] + pad;
  const y = ROAD_CENTERS[row] + pad;
  const w = ROAD_CENTERS[col + 1] - ROAD_CENTERS[col] - pad * 2;
  const h = ROAD_CENTERS[row + 1] - ROAD_CENTERS[row] - pad * 2;
  return { x, y, w, h };
}

export function createCityMap(): CityMapData {
  const roads: RoadLine[] = [];
  for (const pos of ROAD_CENTERS) {
    roads.push({ orientation: 'v', pos, width: ROAD_WIDTH });
    roads.push({ orientation: 'h', pos, width: ROAD_WIDTH });
  }

  const buildings: Building[] = [];
  const trees: TreeProp[] = [];
  const benches: BenchProp[] = [];
  const barrels: FuelBarrel[] = [];
  const speedBreakers: SpeedBreaker[] = [];
  const zones: ZoneLabel[] = [];

  const addBarrelCluster = (prefix: string, cx: number, cy: number) => {
    const coords: Array<[number, number]> = [
      [cx - 118, cy - 42],
      [cx - 42, cy - 42],
      [cx + 34, cy - 42],
      [cx - 118, cy + 42],
      [cx - 42, cy + 42],
      [cx + 34, cy + 42],
    ];
    coords.forEach(([bx, by], idx) => {
      barrels.push({
        id: `${prefix}_${idx}`,
        x: bx,
        y: by,
        radius: 17,
        hp: 30,
        maxHp: 30,
        alive: true,
        respawnTimer: 0,
        fuseTimer: 0,
      });
    });
  };

  // --- BLOCK (0, 0): POLICE HQ ---
  const b00 = blockBounds(0, 0);
  zones.push({ name: 'POLICE HQ', ...b00 });
  buildings.push(
    {
      id: 'police_hq',
      x: b00.x + 42,
      y: b00.y + 38,
      w: b00.w - 84,
      h: 230,
      height: 2.1,
      color: '#1e3a5f',
      roofColor: '#e2e8f0',
      trimColor: '#1d4ed8',
      kind: 'police_station',
      label: 'POLICE HQ',
      hasAc: true,
      hasWaterTank: true,
    },
    {
      id: 'police_annex',
      x: b00.x + 42,
      y: b00.y + 300,
      w: 190,
      h: 215,
      height: 1.5,
      color: '#254a7a',
      roofColor: '#cbd5e1',
      trimColor: '#dc2626',
      kind: 'shop',
      label: 'LOCKUP',
      hasAc: true,
    }
  );
  const policeSpawn: Vec2 = { x: b00.x + 390, y: b00.y + 420 };

  // --- BLOCK (1, 0): BAZAAR MARKET ---
  const b10 = blockBounds(1, 0);
  zones.push({ name: 'BAZAAR MARKET', ...b10 });
  buildings.push(
    { id: 'bazaar_1', x: b10.x + 26, y: b10.y + 28, w: 240, h: 195, height: 1.4, color: '#ea580c', roofColor: '#fed7aa', trimColor: '#9a3412', kind: 'shop', label: 'CHAI CORNER', hasWaterTank: true },
    { id: 'bazaar_2', x: b10.x + 298, y: b10.y + 28, w: 306, h: 195, height: 2.0, color: '#0d9488', roofColor: '#ccfbf1', trimColor: '#115e59', kind: 'apartment', label: 'SHARMA PLAZA', hasAc: true, hasWaterTank: true },
    { id: 'bazaar_3', x: b10.x + 26, y: b10.y + 275, w: 195, h: 255, height: 1.3, color: '#ca8a04', roofColor: '#fef08a', trimColor: '#854d0e', kind: 'house', hasWaterTank: true },
    { id: 'bazaar_4', x: b10.x + 258, y: b10.y + 298, w: 346, h: 230, height: 1.9, color: '#be123c', roofColor: '#fecdd3', trimColor: '#881337', kind: 'apartment', label: 'DHABA SQUARE', hasAc: true }
  );

  // --- BLOCK (2, 0): NORTH BAZAAR ---
  const b20 = blockBounds(2, 0);
  zones.push({ name: 'BAZAAR MARKET', ...b20 });
  buildings.push(
    { id: 'nbaz_1', x: b20.x + 28, y: b20.y + 30, w: 260, h: 205, height: 1.7, color: '#c2410c', roofColor: '#ffedd5', trimColor: '#7c2d12', kind: 'shop', label: 'SWEET SHOP', hasAc: true },
    { id: 'nbaz_2', x: b20.x + 324, y: b20.y + 30, w: 280, h: 205, height: 2.1, color: '#7e22ce', roofColor: '#f3e8ff', trimColor: '#581c87', kind: 'shop', label: 'CINEMA HALL', hasAc: true, hasWaterTank: true },
    { id: 'nbaz_3', x: b20.x + 28, y: b20.y + 282, w: 576, h: 245, height: 2.2, color: '#0369a1', roofColor: '#e0f2fe', trimColor: '#0c4a6e', kind: 'apartment', label: 'SAREE EMPORIUM', hasAc: true, hasWaterTank: true }
  );

  // --- BLOCK (3, 0): SKYLINE TOWERS ---
  const b30 = blockBounds(3, 0);
  zones.push({ name: 'DOWNTOWN', ...b30 });
  buildings.push(
    { id: 'sky_1', x: b30.x + 30, y: b30.y + 34, w: 260, h: 265, height: 2.6, color: '#334155', roofColor: '#cbd5e1', trimColor: '#f59e0b', kind: 'apartment', label: 'SKY TOWER', hasAc: true, hasWaterTank: true },
    { id: 'sky_2', x: b30.x + 326, y: b30.y + 34, w: 274, h: 230, height: 2.4, color: '#1e293b', roofColor: '#94a3b8', trimColor: '#38bdf8', kind: 'apartment', label: 'IT PLAZA', hasAc: true, hasWaterTank: true },
    { id: 'sky_3', x: b30.x + 30, y: b30.y + 340, w: 570, h: 255, height: 2.0, color: '#0f766e', roofColor: '#ccfbf1', trimColor: '#134e4a', kind: 'apartment', label: 'ROYAL HEIGHTS', hasAc: true, hasWaterTank: true }
  );

  // --- BLOCK (4, 0): CRICKET STADIUM / MAIDAN ---
  const b40 = blockBounds(4, 0);
  const stadium: StadiumZone = {
    x: b40.x,
    y: b40.y,
    w: b40.w,
    h: b40.h,
    cx: b40.x + b40.w / 2,
    cy: b40.y + b40.h / 2,
    rx: b40.w * 0.4,
    ry: b40.h * 0.34,
  };
  zones.push({ name: 'CRICKET STADIUM', ...b40 });
  // Stadium seating stands along North, South, West & East edges
  buildings.push(
    { id: 'stad_n', x: b40.x + 92, y: b40.y + 18, w: b40.w - 184, h: 66, height: 1.8, color: '#1e3a8a', roofColor: '#e2e8f0', trimColor: '#f59e0b', kind: 'stadium_stand', label: 'NORTH STAND' },
    { id: 'stad_s', x: b40.x + 92, y: b40.y + b40.h - 84, w: b40.w - 184, h: 66, height: 1.8, color: '#1e3a8a', roofColor: '#e2e8f0', trimColor: '#f59e0b', kind: 'stadium_stand', label: 'SOUTH STAND' },
    { id: 'stad_w', x: b40.x + 14, y: b40.y + 135, w: 58, h: b40.h - 270, height: 1.7, color: '#1e40af', roofColor: '#cbd5e1', trimColor: '#38bdf8', kind: 'stadium_stand' },
    { id: 'stad_e', x: b40.x + b40.w - 72, y: b40.y + 135, w: 58, h: b40.h - 270, height: 1.7, color: '#1e40af', roofColor: '#cbd5e1', trimColor: '#38bdf8', kind: 'stadium_stand' }
  );

  // --- BLOCK (0, 1): OLD TOWN HOUSES ---
  const b01 = blockBounds(0, 1);
  zones.push({ name: 'OLD TOWN', ...b01 });
  buildings.push(
    { id: 'old_1', x: b01.x + 28, y: b01.y + 30, w: 235, h: 245, height: 1.4, color: '#c2410c', roofColor: '#fdba74', trimColor: '#7c2d12', kind: 'house', hasWaterTank: true },
    { id: 'old_2', x: b01.x + 305, y: b01.y + 30, w: 295, h: 205, height: 1.6, color: '#2563eb', roofColor: '#dbeafe', trimColor: '#1e40af', kind: 'house', hasAc: true },
    { id: 'old_3', x: b01.x + 28, y: b01.y + 320, w: 250, h: 270, height: 2.0, color: '#15803d', roofColor: '#bbf7d0', trimColor: '#14532d', kind: 'apartment', hasWaterTank: true },
    { id: 'old_4', x: b01.x + 318, y: b01.y + 295, w: 282, h: 295, height: 1.5, color: '#d97706', roofColor: '#fde68a', trimColor: '#92400e', kind: 'shop', label: 'AUTO GARAGE', hasAc: true }
  );

  // --- BLOCK (1, 1): SUBZI MANDI ---
  const b11 = blockBounds(1, 1);
  zones.push({ name: 'SUBZI MANDI', ...b11 });
  buildings.push(
    { id: 'mandi_1', x: b11.x + 28, y: b11.y + 30, w: 270, h: 175, height: 1.2, color: '#15803d', roofColor: '#dcfce7', trimColor: '#ea580c', kind: 'shop', label: 'SUBZI MANDI' },
    { id: 'mandi_2', x: b11.x + 332, y: b11.y + 30, w: 270, h: 175, height: 1.2, color: '#b45309', roofColor: '#fef3c7', trimColor: '#16a34a', kind: 'shop', label: 'SPICE STALLS' },
    { id: 'mandi_3', x: b11.x + 28, y: b11.y + 255, w: 574, h: 135, height: 1.1, color: '#ca8a04', roofColor: '#fef08a', trimColor: '#713f12', kind: 'warehouse', label: 'FRUIT MARKET' },
    { id: 'mandi_4', x: b11.x + 28, y: b11.y + 432, w: 280, h: 162, height: 1.4, color: '#0d9488', roofColor: '#99f6e4', trimColor: '#115e59', kind: 'kiosk', label: 'JUICE BAR', hasWaterTank: true },
    { id: 'mandi_5', x: b11.x + 340, y: b11.y + 432, w: 262, h: 162, height: 1.5, color: '#be123c', roofColor: '#fecdd3', trimColor: '#881337', kind: 'shop', label: 'COLD STORE', hasAc: true }
  );

  // --- BLOCK (2, 1): DOWNTOWN PLAZA ---
  const b21 = blockBounds(2, 1);
  zones.push({ name: 'DOWNTOWN', ...b21 });
  buildings.push(
    { id: 'comm_1', x: b21.x + 32, y: b21.y + 32, w: 255, h: 275, height: 2.5, color: '#334155', roofColor: '#cbd5e1', trimColor: '#f59e0b', kind: 'apartment', label: 'METRO TOWER', hasAc: true, hasWaterTank: true },
    { id: 'comm_2', x: b21.x + 322, y: b21.y + 32, w: 280, h: 235, height: 2.1, color: '#1d4ed8', roofColor: '#dbeafe', trimColor: '#facc15', kind: 'shop', label: 'CITY BANK', hasAc: true },
    { id: 'comm_3', x: b21.x + 32, y: b21.y + 348, w: 570, h: 248, height: 2.3, color: '#0f766e', roofColor: '#99f6e4', trimColor: '#134e4a', kind: 'apartment', label: 'GRAND ARCADE', hasAc: true, hasWaterTank: true }
  );

  // --- BLOCK (3, 1): DESI PETROL PUMP #1 ---
  const b31 = blockBounds(3, 1);
  const petrolCenter: Vec2 = { x: b31.x + b31.w / 2, y: b31.y + b31.h / 2 + 28 };
  zones.push({ name: 'DESI PETROL PUMP', ...b31 });
  buildings.push(
    {
      id: 'petrol_office',
      x: b31.x + 48,
      y: b31.y + 38,
      w: b31.w - 96,
      h: 128,
      height: 1.4,
      color: '#dc2626',
      roofColor: '#f8fafc',
      trimColor: '#facc15',
      kind: 'petrol_canopy',
      label: 'DESI PETROL PUMP',
      hasAc: true,
    },
    {
      id: 'petrol_kiosk',
      x: b31.x + b31.w - 152,
      y: b31.y + b31.h - 148,
      w: 118,
      h: 118,
      height: 1.1,
      color: '#b45309',
      roofColor: '#fde68a',
      trimColor: '#dc2626',
      kind: 'kiosk',
      label: 'AIR',
    }
  );
  addBarrelCluster('fuel1', petrolCenter.x, petrolCenter.y);

  // --- BLOCK (4, 1): VIP VILLA COLONY (NORTH) ---
  const b41 = blockBounds(4, 1);
  zones.push({ name: 'VIP VILLA COLONY', ...b41 });
  buildings.push(
    { id: 'villa_1', x: b41.x + 36, y: b41.y + 38, w: 245, h: 225, height: 1.6, color: '#f8fafc', roofColor: '#fed7aa', trimColor: '#c2410c', kind: 'villa', label: 'VILLA 01', hasAc: true, hasWaterTank: true },
    { id: 'villa_2', x: b41.x + 324, y: b41.y + 38, w: 252, h: 225, height: 1.7, color: '#f1f5f9', roofColor: '#fde68a', trimColor: '#b45309', kind: 'villa', label: 'VILLA 02', hasAc: true },
    { id: 'villa_3', x: b41.x + 36, y: b41.y + 340, w: 245, h: 235, height: 1.6, color: '#fff7ed', roofColor: '#fecdd3', trimColor: '#be123c', kind: 'villa', label: 'VILLA 03', hasAc: true, hasWaterTank: true },
    { id: 'villa_4', x: b41.x + 324, y: b41.y + 340, w: 252, h: 235, height: 1.8, color: '#f8fafc', roofColor: '#e0f2fe', trimColor: '#0369a1', kind: 'villa', label: 'ROYAL VILLA', hasAc: true, hasWaterTank: true }
  );
  trees.push(
    { x: b41.x + 302, y: b41.y + 298, r: 28, shade: '#1f6f3b' },
    { x: b41.x + 150, y: b41.y + 300, r: 24, shade: '#2c8647' },
    { x: b41.x + 455, y: b41.y + 300, r: 24, shade: '#2c8647' }
  );

  // --- BLOCK (0, 2): CITY HOSPITAL ---
  const b02 = blockBounds(0, 2);
  zones.push({ name: 'CITY HOSPITAL', ...b02 });
  buildings.push({
    id: 'city_hospital',
    x: b02.x + 45,
    y: b02.y + 40,
    w: b02.w - 90,
    h: 255,
    height: 2.3,
    color: '#f8fafc',
    roofColor: '#f1f5f9',
    trimColor: '#ef4444',
    kind: 'hospital',
    label: 'CITY HOSPITAL',
    hasAc: true,
    hasWaterTank: true,
  });
  trees.push(
    { x: b02.x + 76, y: b02.y + b02.h - 72, r: 30, shade: '#2c8647' },
    { x: b02.x + b02.w - 76, y: b02.y + b02.h - 72, r: 30, shade: '#1f6f3b' }
  );
  const hospitalSpawn: Vec2 = { x: b02.x + b02.w / 2, y: b02.y + b02.h - 105 };

  // --- BLOCK (1, 2): CENTRAL AVENUE SHOPS ---
  const b12 = blockBounds(1, 2);
  zones.push({ name: 'DOWNTOWN', ...b12 });
  buildings.push(
    { id: 'cshop_1', x: b12.x + 28, y: b12.y + 32, w: 265, h: 225, height: 1.8, color: '#475569', roofColor: '#e2e8f0', trimColor: '#f97316', kind: 'shop', label: 'ELECTRONICS', hasAc: true },
    { id: 'cshop_2', x: b12.x + 326, y: b12.y + 32, w: 276, h: 225, height: 1.6, color: '#db2777', roofColor: '#fce7f3', trimColor: '#831843', kind: 'shop', label: 'BAKERY', hasWaterTank: true },
    { id: 'cshop_3', x: b12.x + 28, y: b12.y + 318, w: 574, h: 276, height: 2.2, color: '#1e3a8a', roofColor: '#dbeafe', trimColor: '#38bdf8', kind: 'apartment', label: 'CENTRAL COURT', hasAc: true, hasWaterTank: true }
  );

  // --- BLOCK (2, 2): CENTRAL PARK (with animated fountain & benches) ---
  const b22 = blockBounds(2, 2);
  const park = {
    x: b22.x,
    y: b22.y,
    w: b22.w,
    h: b22.h,
    fountainX: b22.x + b22.w / 2,
    fountainY: b22.y + b22.h / 2,
    fountainR: 60,
  };
  zones.push({ name: 'CENTRAL PARK', ...b22 });

  const parkTreeCoords: Array<[number, number, number]> = [
    [park.x + 68, park.y + 68, 34],
    [park.x + 178, park.y + 72, 28],
    [park.x + park.w - 74, park.y + 70, 36],
    [park.x + park.w - 184, park.y + 66, 30],
    [park.x + 74, park.y + park.h - 74, 35],
    [park.x + 188, park.y + park.h - 68, 28],
    [park.x + park.w - 76, park.y + park.h - 76, 34],
    [park.x + park.w - 184, park.y + park.h - 70, 30],
    [park.x + 82, park.y + park.h / 2 - 96, 26],
    [park.x + park.w - 82, park.y + park.h / 2 + 98, 28],
  ];
  for (const [tx, ty, tr] of parkTreeCoords) {
    trees.push({ x: tx, y: ty, r: tr, shade: tr > 32 ? '#1f6f3b' : '#2c8647' });
  }
  benches.push(
    { x: park.fountainX - 96, y: park.fountainY - 82, angle: Math.PI / 4 },
    { x: park.fountainX + 96, y: park.fountainY - 82, angle: -Math.PI / 4 },
    { x: park.fountainX - 96, y: park.fountainY + 82, angle: -Math.PI / 4 },
    { x: park.fountainX + 96, y: park.fountainY + 82, angle: Math.PI / 4 },
    { x: park.fountainX - 42, y: park.y + 122, angle: Math.PI / 2 },
    { x: park.fountainX + 42, y: park.y + park.h - 122, angle: Math.PI / 2 }
  );

  // --- BLOCK (3, 2): LAKEFRONT PARK ---
  const b32 = blockBounds(3, 2);
  const lake: LakeZone = {
    x: b32.x,
    y: b32.y,
    w: b32.w,
    h: b32.h,
    cx: b32.x + b32.w / 2,
    cy: b32.y + b32.h / 2,
    rx: b32.w * 0.36,
    ry: b32.h * 0.32,
  };
  zones.push({ name: 'LAKEFRONT PARK', ...b32 });
  trees.push(
    { x: b32.x + 68, y: b32.y + 72, r: 34, shade: '#1f6f3b' },
    { x: b32.x + b32.w - 68, y: b32.y + 72, r: 32, shade: '#2c8647' },
    { x: b32.x + 68, y: b32.y + b32.h - 72, r: 34, shade: '#2c8647' },
    { x: b32.x + b32.w - 68, y: b32.y + b32.h - 72, r: 34, shade: '#1f6f3b' },
    { x: b32.x + b32.w / 2, y: b32.y + 52, r: 26, shade: '#1f6f3b' }
  );
  benches.push(
    { x: b32.x + b32.w / 2 - 70, y: b32.y + b32.h - 62, angle: 0 },
    { x: b32.x + b32.w / 2 + 70, y: b32.y + b32.h - 62, angle: 0 }
  );

  // --- BLOCK (4, 2): VIP VILLA COLONY (SOUTH) ---
  const b42 = blockBounds(4, 2);
  zones.push({ name: 'VIP VILLA COLONY', ...b42 });
  buildings.push(
    { id: 'villa_5', x: b42.x + 36, y: b42.y + 38, w: 245, h: 225, height: 1.7, color: '#f8fafc', roofColor: '#d9f99d', trimColor: '#4d7c0f', kind: 'villa', label: 'PALM VILLA', hasAc: true, hasWaterTank: true },
    { id: 'villa_6', x: b42.x + 324, y: b42.y + 38, w: 252, h: 225, height: 1.6, color: '#fefce8', roofColor: '#fed7aa', trimColor: '#c2410c', kind: 'villa', label: 'CLUBHOUSE', hasAc: true },
    { id: 'villa_7', x: b42.x + 36, y: b42.y + 340, w: 540, h: 240, height: 2.0, color: '#f1f5f9', roofColor: '#fde68a', trimColor: '#b45309', kind: 'villa', label: 'VIP RESIDENCY', hasAc: true, hasWaterTank: true }
  );

  // --- BLOCK (0, 3): WEST RESIDENCY ---
  const b03 = blockBounds(0, 3);
  zones.push({ name: 'WEST RESIDENCY', ...b03 });
  buildings.push(
    { id: 'wres_1', x: b03.x + 32, y: b03.y + 32, w: 280, h: 245, height: 2.1, color: '#7c3aed', roofColor: '#ede9fe', trimColor: '#4c1d95', kind: 'apartment', label: 'LOTUS APT', hasAc: true, hasWaterTank: true },
    { id: 'wres_2', x: b03.x + 346, y: b03.y + 32, w: 254, h: 245, height: 1.6, color: '#e11d48', roofColor: '#ffe4e6', trimColor: '#881337', kind: 'house', hasWaterTank: true },
    { id: 'wres_3', x: b03.x + 32, y: b03.y + 325, w: 568, h: 270, height: 2.0, color: '#059669', roofColor: '#d1fae5', trimColor: '#064e3b', kind: 'apartment', label: 'SHANTI VIHAR', hasAc: true, hasWaterTank: true }
  );

  // --- BLOCK (1, 3): CONSTRUCTION YARD ---
  const b13 = blockBounds(1, 3);
  zones.push({ name: 'CONSTRUCTION YARD', ...b13 });
  buildings.push(
    { id: 'const_1', x: b13.x + 34, y: b13.y + 36, w: 270, h: 245, height: 2.2, color: '#64748b', roofColor: '#94a3b8', trimColor: '#facc15', kind: 'warehouse', label: 'SITE BLOCK A' },
    { id: 'const_2', x: b13.x + 350, y: b13.y + 36, w: 250, h: 205, height: 1.5, color: '#78716c', roofColor: '#d6d3d1', trimColor: '#ea580c', kind: 'warehouse', label: 'CEMENT YARD' },
    { id: 'const_3', x: b13.x + 34, y: b13.y + 345, w: 220, h: 225, height: 1.3, color: '#ca8a04', roofColor: '#fef08a', trimColor: '#422006', kind: 'kiosk', label: 'SITE OFFICE' }
  );

  // --- BLOCK (2, 3): SOUTH COLONY ---
  const b23 = blockBounds(2, 3);
  zones.push({ name: 'SOUTH COLONY', ...b23 });
  buildings.push(
    { id: 'col_1', x: b23.x + 32, y: b23.y + 30, w: 272, h: 235, height: 1.5, color: '#b91c1c', roofColor: '#fee2e2', trimColor: '#7f1d1d', kind: 'house', hasWaterTank: true },
    { id: 'col_2', x: b23.x + 336, y: b23.y + 30, w: 264, h: 235, height: 1.6, color: '#0284c7', roofColor: '#e0f2fe', trimColor: '#075985', kind: 'house', hasAc: true },
    { id: 'col_3', x: b23.x + 32, y: b23.y + 318, w: 568, h: 274, height: 2.0, color: '#65a30d', roofColor: '#ecfccb', trimColor: '#3f6212', kind: 'apartment', label: 'GREEN ENCLAVE', hasAc: true, hasWaterTank: true }
  );

  // --- BLOCK (3, 3): CARGO TERMINAL ---
  const b33 = blockBounds(3, 3);
  zones.push({ name: 'AIRPORT CARGO', ...b33 });
  buildings.push(
    { id: 'cargo_1', x: b33.x + 32, y: b33.y + 34, w: 275, h: 490, height: 1.9, color: '#475569', roofColor: '#94a3b8', trimColor: '#ea580c', kind: 'warehouse', label: 'CARGO DEPOT', hasAc: true },
    { id: 'cargo_2', x: b33.x + 345, y: b33.y + 34, w: 252, h: 230, height: 1.5, color: '#a16207', roofColor: '#fef3c7', trimColor: '#713f12', kind: 'warehouse', label: 'HANGAR B' },
    { id: 'cargo_3', x: b33.x + 345, y: b33.y + 300, w: 252, h: 224, height: 1.4, color: '#334155', roofColor: '#cbd5e1', trimColor: '#facc15', kind: 'shop', label: 'LOGISTICS', hasAc: true }
  );

  // --- BLOCK (4, 3): AIRPORT APRON & ATC TOWER ---
  const b43 = blockBounds(4, 3);
  zones.push({ name: 'DESI AIRPORT', ...b43 });
  buildings.push(
    {
      id: 'atc_tower',
      x: b43.x + b43.w - 178,
      y: b43.y + 36,
      w: 138,
      h: 138,
      height: 2.6,
      color: '#e2e8f0',
      roofColor: '#0f172a',
      trimColor: '#ef4444',
      kind: 'atc_tower',
      label: 'ATC',
    },
    {
      id: 'airport_terminal',
      x: b43.x + 34,
      y: b43.y + 36,
      w: 360,
      h: 200,
      height: 1.9,
      color: '#0369a1',
      roofColor: '#e0f2fe',
      trimColor: '#facc15',
      kind: 'shop',
      label: 'DESI TERMINAL',
      hasAc: true,
    }
  );

  // --- BLOCK (0, 4): HIGHWAY PETROL PUMP #2 (South-West) ---
  const b04 = blockBounds(0, 4);
  const petrolCenter2: Vec2 = { x: b04.x + b04.w / 2, y: b04.y + b04.h / 2 + 28 };
  zones.push({ name: 'HIGHWAY PETROL PUMP', ...b04 });
  buildings.push(
    {
      id: 'petrol2_office',
      x: b04.x + 48,
      y: b04.y + 38,
      w: b04.w - 96,
      h: 124,
      height: 1.4,
      color: '#b91c1c',
      roofColor: '#f8fafc',
      trimColor: '#facc15',
      kind: 'petrol_canopy',
      label: 'HIGHWAY PETROL',
      hasAc: true,
    },
    {
      id: 'petrol2_kiosk',
      x: b04.x + 36,
      y: b04.y + b04.h - 148,
      w: 118,
      h: 118,
      height: 1.1,
      color: '#b45309',
      roofColor: '#fde68a',
      trimColor: '#dc2626',
      kind: 'kiosk',
      label: 'TYRE',
    }
  );
  addBarrelCluster('fuel2', petrolCenter2.x, petrolCenter2.y);

  // --- BLOCK (1, 4): SOUTH-WEST GODOWNS ---
  const b14 = blockBounds(1, 4);
  zones.push({ name: 'GODOWN AREA', ...b14 });
  buildings.push(
    { id: 'swg_1', x: b14.x + 32, y: b14.y + 38, w: 280, h: 495, height: 1.7, color: '#475569', roofColor: '#94a3b8', trimColor: '#f59e0b', kind: 'warehouse', label: 'GODOWN 01' },
    { id: 'swg_2', x: b14.x + 348, y: b14.y + 38, w: 254, h: 230, height: 1.4, color: '#9a3412', roofColor: '#ffedd5', trimColor: '#431407', kind: 'warehouse', label: 'TRUCK DEPOT' },
    { id: 'swg_3', x: b14.x + 348, y: b14.y + 305, w: 254, h: 228, height: 1.3, color: '#0f766e', roofColor: '#ccfbf1', trimColor: '#115e59', kind: 'shop', label: 'WORKSHOP' }
  );

  // --- BLOCK (2, 4): HIGHWAY DHABA STRIP ---
  const b24 = blockBounds(2, 4);
  zones.push({ name: 'HIGHWAY DHABA', ...b24 });
  buildings.push(
    { id: 'dhaba_1', x: b24.x + 34, y: b24.y + 42, w: 268, h: 220, height: 1.4, color: '#d97706', roofColor: '#fef3c7', trimColor: '#b91c1c', kind: 'shop', label: 'PUNJABI DHABA', hasWaterTank: true },
    { id: 'dhaba_2', x: b24.x + 338, y: b24.y + 42, w: 264, h: 220, height: 1.7, color: '#be185d', roofColor: '#fce7f3', trimColor: '#831843', kind: 'apartment', label: 'HIGHWAY MOTEL', hasAc: true },
    { id: 'dhaba_3', x: b24.x + 34, y: b24.y + 312, w: 568, h: 245, height: 1.5, color: '#1e3a5f', roofColor: '#cbd5e1', trimColor: '#38bdf8', kind: 'warehouse', label: 'AUTO PARTS', hasAc: true }
  );

  // --- BLOCKS (3, 4) + (4, 4): DESI AIRPORT & RUNWAY (South-East strip) ---
  const b34 = blockBounds(3, 4);
  const b44 = blockBounds(4, 4);
  const airport: AirportZone = {
    x: b34.x,
    y: b34.y,
    w: b44.x + b44.w - b34.x,
    h: b34.h,
    runwayX: b34.x + 28,
    runwayY: b34.y + Math.floor(b34.h / 2) - 86,
    runwayW: b44.x + b44.w - b34.x - 56,
    runwayH: 172,
    supercarSpawn: { x: b43.x + 240, y: b43.y + 420 },
    heliPad: { x: b43.x + 485, y: b43.y + 420 },
  };
  zones.push({ name: 'AIRPORT RUNWAY', x: airport.x, y: airport.y, w: airport.w, h: airport.h });

  // Outer-edge trees framing the expanded 5200x5200 city boundary
  for (let i = 180; i < WORLD_SIZE; i += 340) {
    trees.push({ x: 96, y: i, r: 30 + ((i * 7) % 10), shade: '#1f6f3b' });
    trees.push({ x: WORLD_SIZE - 96, y: i + 80, r: 30 + ((i * 5) % 10), shade: '#2c8647' });
    trees.push({ x: i + 60, y: 96, r: 28 + ((i * 3) % 10), shade: '#2c8647' });
    trees.push({ x: i, y: WORLD_SIZE - 96, r: 30 + ((i * 9) % 10), shade: '#1f6f3b' });
  }

  // --- 8 STUNT RAMPS across major avenues & the Airport Runway ---
  const ramps: StuntRamp[] = [
    // Around Central Park avenues
    { id: 'ramp_1', x: 2510 - 48, y: 2080 - 38, w: 96, h: 76, angle: 0 },
    { id: 'ramp_2', x: 2510 - 48, y: 2940 - 38, w: 96, h: 76, angle: Math.PI },
    { id: 'ramp_3', x: 2080 - 38, y: 2510 - 48, w: 76, h: 96, angle: -Math.PI / 2 },
    { id: 'ramp_4', x: 2940 - 38, y: 2510 - 48, w: 76, h: 96, angle: Math.PI / 2 },
    // Outer avenues
    { id: 'ramp_5', x: 1650 - 48, y: 360 - 38, w: 96, h: 76, angle: 0 },
    { id: 'ramp_6', x: 360 - 38, y: 3370 - 48, w: 76, h: 96, angle: Math.PI / 2 },
    // Airport Runway high-speed ramps
    { id: 'ramp_7', x: airport.runwayX + 260, y: airport.runwayY + airport.runwayH / 2 - 38, w: 96, h: 76, angle: 0 },
    { id: 'ramp_8', x: airport.runwayX + airport.runwayW - 356, y: airport.runwayY + airport.runwayH / 2 - 38, w: 96, h: 76, angle: Math.PI },
  ];

  // Authentic Desi yellow-black speed breakers placed along key city segments
  speedBreakers.push(
    { x: 1640, y: 1220 - ROAD_WIDTH / 2 + 12, w: 18, h: ROAD_WIDTH - 24, orientation: 'v' },
    { x: 2500, y: 1220 - ROAD_WIDTH / 2 + 12, w: 18, h: ROAD_WIDTH - 24, orientation: 'v' },
    { x: 1220 - ROAD_WIDTH / 2 + 12, y: 1650, w: ROAD_WIDTH - 24, h: 18, orientation: 'h' },
    { x: 2080 - ROAD_WIDTH / 2 + 12, y: 1650, w: ROAD_WIDTH - 24, h: 18, orientation: 'h' },
    { x: 3370, y: 2080 - ROAD_WIDTH / 2 + 12, w: 18, h: ROAD_WIDTH - 24, orientation: 'v' },
    { x: 1650, y: 2940 - ROAD_WIDTH / 2 + 12, w: 18, h: ROAD_WIDTH - 24, orientation: 'v' },
    { x: 1220 - ROAD_WIDTH / 2 + 12, y: 3370, w: ROAD_WIDTH - 24, h: 18, orientation: 'h' },
    { x: 2940 - ROAD_WIDTH / 2 + 12, y: 3370, w: ROAD_WIDTH - 24, h: 18, orientation: 'h' },
    { x: 2510, y: 3800 - ROAD_WIDTH / 2 + 12, w: 18, h: ROAD_WIDTH - 24, orientation: 'v' },
    { x: 1650, y: 4640 - ROAD_WIDTH / 2 + 12, w: 18, h: ROAD_WIDTH - 24, orientation: 'v' }
  );

  // Street lights along every intersection for Night mode glow
  const streetLights: Vec2[] = [];
  for (const vx of ROAD_CENTERS) {
    for (const hy of ROAD_CENTERS) {
      const o = ROAD_WIDTH / 2 + 12;
      streetLights.push({ x: vx - o, y: hy - o });
      streetLights.push({ x: vx + o, y: hy + o });
    }
  }

  // --- EXPANDED 4x OPEN-WORLD LANDMARKS ---
  const river = { x: 5060, y: 0, w: 460, h: WORLD_SIZE };
  const bridges = [
    { x: 5020, y: 1220 - ROAD_WIDTH / 2, w: 540, h: ROAD_WIDTH },
    { x: 5020, y: 2940 - ROAD_WIDTH / 2, w: 540, h: ROAD_WIDTH },
    { x: 5020, y: 4640 - ROAD_WIDTH / 2, w: 540, h: ROAD_WIDTH },
    { x: 5020, y: 7120 - ROAD_WIDTH / 2, w: 540, h: ROAD_WIDTH },
  ];

  // HIGH-SECURITY MILITARY BASE (ARMY CANTT) — North-East across the Highway Bridge
  const militaryBase = {
    x: 6040,
    y: 540,
    w: 3420,
    h: 2240,
    gateX: 6040,
    gateY: 1650,
    helipad: { x: 8560, y: 1180 },
    tankSpawn: { x: 6720, y: 1220 },
    jetSpawn: { x: 8220, y: 2120 },
  };
  zones.push({ name: 'ARMY CANTT BASE', x: militaryBase.x, y: militaryBase.y, w: militaryBase.w, h: militaryBase.h });
  buildings.push(
    { id: 'mil_hq', x: 6420, y: 760, w: 560, h: 280, height: 2.2, color: '#3f4f3c', roofColor: '#6b7b63', trimColor: '#facc15', kind: 'warehouse', label: 'ARMY COMMAND', hasAc: true },
    { id: 'mil_hangar', x: 7320, y: 780, w: 680, h: 360, height: 2.0, color: '#4d5d47', roofColor: '#8d9b84', trimColor: '#1f2937', kind: 'warehouse', label: 'JET HANGAR' },
    { id: 'mil_barracks', x: 6420, y: 2160, w: 620, h: 260, height: 1.5, color: '#56644f', roofColor: '#98a690', trimColor: '#dc2626', kind: 'house', label: 'BARRACKS' }
  );

  // INDUSTRIAL AREA — Mid-East
  const industrialZone = { x: 6040, y: 3140, w: 3420, h: 2600 };
  zones.push({ name: 'INDUSTRIAL ZONE', ...industrialZone });
  buildings.push(
    { id: 'ind_1', x: 6260, y: 3340, w: 680, h: 460, height: 2.1, color: '#475569', roofColor: '#94a3b8', trimColor: '#f97316', kind: 'warehouse', label: 'STEEL WORKS' },
    { id: 'ind_2', x: 7320, y: 3380, w: 720, h: 480, height: 2.0, color: '#57534e', roofColor: '#a8a29e', trimColor: '#eab308', kind: 'warehouse', label: 'POWER PLANT' },
    { id: 'ind_3', x: 6260, y: 4220, w: 860, h: 520, height: 1.8, color: '#334155', roofColor: '#cbd5e1', trimColor: '#0284c7', kind: 'warehouse', label: 'SHIPPING YARD' },
    { id: 'ind_4', x: 7520, y: 4260, w: 640, h: 440, height: 1.7, color: '#64748b', roofColor: '#cbd5e1', trimColor: '#ef4444', kind: 'warehouse', label: 'REFINERY' }
  );
  addBarrelCluster('ind_fuel', 8560, 4440);

  // RURAL / HIGHWAY ZONE — South & Far South-East
  const ruralZone = { x: 520, y: 6100, w: 4320, h: 3420 };
  zones.push({ name: 'RURAL HIGHWAY', ...ruralZone });
  buildings.push(
    { id: 'rur_dhaba1', x: 1460, y: 6340, w: 420, h: 260, height: 1.3, color: '#b45309', roofColor: '#fde68a', trimColor: '#dc2626', kind: 'shop', label: 'GRAND DHABA' },
    { id: 'rur_farm1', x: 3120, y: 6420, w: 380, h: 240, height: 1.2, color: '#ca8a04', roofColor: '#fef08a', trimColor: '#713f12', kind: 'house', label: 'FARM HOUSE' },
    { id: 'rur_motel', x: 2240, y: 7620, w: 540, h: 280, height: 1.6, color: '#be185d', roofColor: '#fce7f3', trimColor: '#facc15', kind: 'apartment', label: 'HIGHWAY MOTEL' }
  );
  for (let rx = 740; rx <= 4600; rx += 540) {
    for (let ry = 6960; ry <= 9300; ry += 620) {
      trees.push({ x: rx, y: ry, r: 34 + ((rx + ry) % 10), shade: ry % 2 === 0 ? '#1f6f3b' : '#2c8647' });
    }
  }

  // PERSONAL SAFE HOUSE VILLA & GARAGE (near South-West Highway & Park)
  const safeHouse = {
    x: 620,
    y: 5060,
    w: 960,
    h: 720,
    garageX: 1180,
    garageY: 5440,
    healX: 880,
    healY: 5440,
  };
  zones.push({ name: 'SAFE HOUSE VILLA', x: safeHouse.x, y: safeHouse.y, w: safeHouse.w, h: safeHouse.h });
  buildings.push(
    { id: 'safehouse_villa', x: 680, y: 5120, w: 460, h: 250, height: 1.8, color: '#f8fafc', roofColor: '#e0f2fe', trimColor: '#10b981', kind: 'villa', label: 'MY VILLA', hasAc: true, hasWaterTank: true },
    { id: 'safehouse_garage', x: 1200, y: 5120, w: 310, h: 240, height: 1.4, color: '#334155', roofColor: '#cbd5e1', trimColor: '#22c55e', kind: 'warehouse', label: 'GARAGE' }
  );

  // Extra Mega Stunt Ramps along the highway bridge & South-East Airport Stunt Zone
  ramps.push(
    { id: 'mega_ramp_1', x: 5260 - 60, y: 2940 - 44, w: 120, h: 88, angle: 0 },
    { id: 'mega_ramp_2', x: 6500 - 60, y: 7120 - 44, w: 120, h: 88, angle: 0 },
    { id: 'mega_ramp_3', x: 7800 - 60, y: 7120 - 44, w: 120, h: 88, angle: Math.PI },
    { id: 'mega_ramp_4', x: 3400 - 60, y: 8460 - 44, w: 120, h: 88, angle: 0 }
  );

  // Spawn player on North Park Ave just west of the first stunt ramp
  const playerSpawn: Vec2 = { x: 2330, y: 2080 };

  return {
    width: WORLD_SIZE,
    height: WORLD_SIZE,
    roads,
    roadWidth: ROAD_WIDTH,
    sidewalkWidth: SIDEWALK_WIDTH,
    buildings,
    ramps,
    barrels,
    trees,
    benches,
    speedBreakers,
    park,
    airport,
    stadium,
    lake,
    militaryBase,
    safeHouse,
    industrialZone,
    ruralZone,
    river,
    bridges,
    zones,
    policeSpawn,
    hospitalSpawn,
    petrolCenter,
    petrolCenter2,
    playerSpawn,
    streetLights,
  };
}

export function isPointOnRoad(x: number, y: number): boolean {
  const half = ROAD_WIDTH / 2;
  return ROAD_CENTERS.some((c) => Math.abs(x - c) <= half || Math.abs(y - c) <= half);
}

export function circleIntersectsRect(
  cx: number,
  cy: number,
  r: number,
  rx: number,
  ry: number,
  rw: number,
  rh: number
): boolean {
  const closestX = Math.max(rx, Math.min(cx, rx + rw));
  const closestY = Math.max(ry, Math.min(cy, ry + rh));
  const dx = cx - closestX;
  const dy = cy - closestY;
  return dx * dx + dy * dy < r * r;
}

/**
 * Resolves circle vs axis-aligned rectangle collision by pushing the circle out
 * along the minimum translation vector (MTV) so entities slide smoothly along walls.
 */
export function resolveCircleRect(
  cx: number,
  cy: number,
  r: number,
  rx: number,
  ry: number,
  rw: number,
  rh: number
): { hit: boolean; nx: number; ny: number; pushX: number; pushY: number } {
  const closestX = Math.max(rx, Math.min(cx, rx + rw));
  const closestY = Math.max(ry, Math.min(cy, ry + rh));
  const dx = cx - closestX;
  const dy = cy - closestY;
  const distSq = dx * dx + dy * dy;

  if (distSq >= r * r) {
    return { hit: false, nx: 0, ny: 0, pushX: 0, pushY: 0 };
  }

  if (distSq > 0.0001) {
    const dist = Math.sqrt(distSq);
    const nx = dx / dist;
    const ny = dy / dist;
    const pen = r - dist;
    return { hit: true, nx, ny, pushX: nx * pen, pushY: ny * pen };
  }

  const left = cx - rx;
  const right = rx + rw - cx;
  const top = cy - ry;
  const bottom = ry + rh - cy;
  const minSide = Math.min(left, right, top, bottom);
  if (minSide === left) return { hit: true, nx: -1, ny: 0, pushX: -(left + r), pushY: 0 };
  if (minSide === right) return { hit: true, nx: 1, ny: 0, pushX: right + r, pushY: 0 };
  if (minSide === top) return { hit: true, nx: 0, ny: -1, pushX: 0, pushY: -(top + r) };
  return { hit: true, nx: 0, ny: 1, pushX: 0, pushY: bottom + r };
}
