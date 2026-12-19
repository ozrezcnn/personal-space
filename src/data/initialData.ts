import type { CoverPreset, SpaceNode } from '../types';

const svgToDataUri = (svg: string) =>
  `data:image/svg+xml;utf8,${encodeURIComponent(svg.trim())}`;

export const COVER_PRESETS: CoverPreset[] = [
  {
    id: 'fitness',
    label: 'Движение',
    accent: '#34d399',
    image: svgToDataUri(`
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 320">
        <defs>
          <linearGradient id="g1" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="#0f2922"/>
            <stop offset="100%" stop-color="#194a3c"/>
          </linearGradient>
        </defs>
        <rect width="600" height="320" fill="url(#g1)"/>
        <circle cx="470" cy="80" r="110" fill="#34d399" fill-opacity="0.12"/>
        <path d="M0 245 Q 140 165, 290 220 T 600 175 L 600 320 L 0 320 Z" fill="#34d399" fill-opacity="0.18"/>
        <path d="M0 275 Q 180 215, 360 255 T 600 225 L 600 320 L 0 320 Z" fill="#34d399" fill-opacity="0.28"/>
      </svg>
    `),
  },
  {
    id: 'nutrition',
    label: 'Баланс',
    accent: '#60a5fa',
    image: svgToDataUri(`
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 320">
        <defs>
          <linearGradient id="g2" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="#111c33"/>
            <stop offset="100%" stop-color="#1e3a5f"/>
          </linearGradient>
        </defs>
        <rect width="600" height="320" fill="url(#g2)"/>
        <circle cx="150" cy="110" r="85" fill="#60a5fa" fill-opacity="0.14"/>
        <circle cx="430" cy="210" r="120" fill="#93c5fd" fill-opacity="0.1"/>
        <path d="M70 250 C 180 120, 380 120, 520 250" stroke="#60a5fa" stroke-width="3" stroke-opacity="0.45" fill="none"/>
      </svg>
    `),
  },
  {
    id: 'personal',
    label: 'Тепло',
    accent: '#fbbf24',
    image: svgToDataUri(`
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 320">
        <defs>
          <linearGradient id="g3" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="#271b12"/>
            <stop offset="100%" stop-color="#452b18"/>
          </linearGradient>
        </defs>
        <rect width="600" height="320" fill="url(#g3)"/>
        <circle cx="300" cy="145" r="95" fill="#fbbf24" fill-opacity="0.18"/>
        <circle cx="300" cy="145" r="52" fill="#fbbf24" fill-opacity="0.22"/>
        <path d="M0 250 L 180 190 L 340 245 L 490 175 L 600 225 L 600 320 L 0 320 Z" fill="#f59e0b" fill-opacity="0.16"/>
      </svg>
    `),
  },
  {
    id: 'finance',
    label: 'Графит',
    accent: '#a78bfa',
    image: svgToDataUri(`
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 320">
        <defs>
          <linearGradient id="g4" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="#181726"/>
            <stop offset="100%" stop-color="#2a2645"/>
          </linearGradient>
        </defs>
        <rect width="600" height="320" fill="url(#g4)"/>
        <rect x="80" y="190" width="54" height="130" rx="8" fill="#a78bfa" fill-opacity="0.2"/>
        <rect x="170" y="150" width="54" height="170" rx="8" fill="#a78bfa" fill-opacity="0.28"/>
        <rect x="260" y="115" width="54" height="205" rx="8" fill="#a78bfa" fill-opacity="0.36"/>
        <rect x="350" y="80" width="54" height="240" rx="8" fill="#a78bfa" fill-opacity="0.24"/>
      </svg>
    `),
  },
  {
    id: 'minimal',
    label: 'Минимал',
    accent: '#94a3b8',
    image: svgToDataUri(`
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 320">
        <rect width="600" height="320" fill="#1b1e26"/>
        <circle cx="480" cy="240" r="140" fill="#ffffff" fill-opacity="0.04"/>
        <circle cx="140" cy="70" r="90" fill="#ffffff" fill-opacity="0.03"/>
        <line x1="60" y1="260" x2="540" y2="60" stroke="#ffffff" stroke-opacity="0.07" stroke-width="2"/>
      </svg>
    `),
  },
];

const now = Date.now();
const hour = 3600 * 1000;

export const INITIAL_NODES: Record<string, SpaceNode> = {
  'tile-weight': {
    id: 'tile-weight',
    parentId: null,
    type: 'tile',
    title: 'Похудение',
    order: 0,
    pinned: true,
    coverImage: COVER_PRESETS[0].image,
    accentColor: COVER_PRESETS[0].accent,
    createdAt: now - 72 * hour,
    updatedAt: now - 2 * hour,
  },
  'tile-personal': {
    id: 'tile-personal',
    parentId: null,
    type: 'tile',
    title: 'Личное',
    order: 1,
    coverImage: COVER_PRESETS[2].image,
    accentColor: COVER_PRESETS[2].accent,
    createdAt: now - 120 * hour,
    updatedAt: now - 10 * hour,
  },
  'tile-finance': {
    id: 'tile-finance',
    parentId: null,
    type: 'tile',
    title: 'Финансы',
    order: 2,
    coverImage: COVER_PRESETS[3].image,
    accentColor: COVER_PRESETS[3].accent,
    createdAt: now - 200 * hour,
    updatedAt: now - 24 * hour,
  },
  'tile-projects': {
    id: 'tile-projects',
    parentId: null,
    type: 'tile',
    title: 'Проекты',
    order: 3,
    coverImage: COVER_PRESETS[4].image,
    accentColor: COVER_PRESETS[4].accent,
    createdAt: now - 48 * hour,
    updatedAt: now - 5 * hour,
  },
  'note-quick': {
    id: 'note-quick',
    parentId: null,
    type: 'note',
    title: 'Быстрая заметка',
    order: 0,
    coverImage: COVER_PRESETS[4].image,
    content:
      'Идея: хранить все личные пространства локально в одном зашифрованном контейнере.\n\nПо клику на плитку открываются вложенные разделы и заметки.',
    createdAt: now - 12 * hour,
    updatedAt: now - 1 * hour,
  },

  // Inside "Похудение"
  'tile-nutrition': {
    id: 'tile-nutrition',
    parentId: 'tile-weight',
    type: 'tile',
    title: 'Питание и КБЖУ',
    order: 0,
    coverImage: COVER_PRESETS[1].image,
    accentColor: COVER_PRESETS[1].accent,
    createdAt: now - 60 * hour,
    updatedAt: now - 4 * hour,
  },
  'tile-workouts': {
    id: 'tile-workouts',
    parentId: 'tile-weight',
    type: 'tile',
    title: 'Тренировки',
    order: 1,
    coverImage: COVER_PRESETS[0].image,
    accentColor: COVER_PRESETS[0].accent,
    createdAt: now - 58 * hour,
    updatedAt: now - 6 * hour,
  },
  'chart-weight': {
    id: 'chart-weight',
    parentId: 'tile-weight',
    type: 'chart',
    title: 'Динамика веса',
    order: 0,
    pinned: true,
    unit: 'кг',
    goal: 76,
    accentColor: '#34d399',
    createdAt: now - 55 * hour,
    updatedAt: now - 1 * hour,
    entries: [
      { id: 'w-1', date: '2026-11-18', value: 84.5, note: 'Старт' },
      { id: 'w-2', date: '2026-11-25', value: 83.8, note: 'Первая неделя' },
      { id: 'w-3', date: '2026-12-02', value: 83.1, note: 'Добавил шаги' },
      { id: 'w-4', date: '2026-12-09', value: 82.6, note: 'Без сахара' },
      { id: 'w-5', date: '2026-12-16', value: 81.9, note: 'Стабильный дефицит' },
    ],
  },
  'album-progress': {
    id: 'album-progress',
    parentId: 'tile-weight',
    type: 'album',
    title: 'Прогресс по фото',
    order: 1,
    createdAt: now - 52 * hour,
    updatedAt: now - 3 * hour,
    photos: [
      {
        id: 'ph-1',
        date: '2026-11-18',
        dataUrl: COVER_PRESETS[2].image,
        caption: 'Старт — 84.5 кг',
      },
      {
        id: 'ph-2',
        date: '2026-12-02',
        dataUrl: COVER_PRESETS[1].image,
        caption: 'Неделя 2 — 83.1 кг',
      },
      {
        id: 'ph-3',
        date: '2026-12-16',
        dataUrl: COVER_PRESETS[0].image,
        caption: 'Месяц — 81.9 кг',
      },
    ],
  },
  'note-weight-log': {
    id: 'note-weight-log',
    parentId: 'tile-weight',
    type: 'note',
    title: 'Замеры и вес',
    order: 1,
    coverImage: COVER_PRESETS[0].image,
    content:
      'Старт: 84.5 кг\nЦель: 76.0 кг\n\nНеделя 1: 83.8 кг (-0.7 кг)\nНеделя 2: 83.1 кг (-0.7 кг)\n\nСамочувствие отличное, держу дефицит ~350 ккал.',
    createdAt: now - 50 * hour,
    updatedAt: now - 2 * hour,
  },
  'note-weight-rules': {
    id: 'note-weight-rules',
    parentId: 'tile-weight',
    type: 'note',
    title: 'Базовые правила',
    order: 2,
    content:
      '1. Вода: минимум 2 литра в день\n2. Белок: 1.6–1.8 г на кг веса\n3. Шаги: от 8 000 ежедневно\n4. Сон: не меньше 7.5 часов',
    createdAt: now - 45 * hour,
    updatedAt: now - 15 * hour,
  },

  // Inside "Питание и КБЖУ"
  'note-breakfasts': {
    id: 'note-breakfasts',
    parentId: 'tile-nutrition',
    type: 'note',
    title: 'Идеи завтраков',
    order: 0,
    content:
      '- Овсянка на воде с ягодами и протеином (~420 ккал)\n- Скрэмбл из 3 яиц + авокадо + тост (~460 ккал)\n- Творог 5% с греческим йогуртом (~340 ккал)',
    createdAt: now - 30 * hour,
    updatedAt: now - 4 * hour,
  },

  // Inside "Тренировки"
  'note-split': {
    id: 'note-split',
    parentId: 'tile-workouts',
    type: 'note',
    title: 'План на неделю',
    order: 0,
    content:
      'Пн: Силовая (верх тела) + 20 мин ходьба\nСр: Силовая (низ тела)\nПт: Фулбоди + интервальное кардио\nСб: Длинная прогулка',
    createdAt: now - 28 * hour,
    updatedAt: now - 6 * hour,
  },

  // Inside "Личное"
  'note-diary': {
    id: 'note-diary',
    parentId: 'tile-personal',
    type: 'note',
    title: 'Дневник',
    order: 0,
    content:
      'Спокойный фокус на главном. Меньше шума, больше системности в делах и здоровье.',
    createdAt: now - 40 * hour,
    updatedAt: now - 10 * hour,
  },

  // Inside "Финансы"
  'note-budget': {
    id: 'note-budget',
    parentId: 'tile-finance',
    type: 'note',
    title: 'Бюджет на месяц',
    order: 0,
    content:
      'Обязательные расходы: 45%\nНакопления / резерв: 30%\nСвободные траты: 25%',
    createdAt: now - 80 * hour,
    updatedAt: now - 24 * hour,
  },

  // Inside "Проекты"
  'note-arch': {
    id: 'note-arch',
    parentId: 'tile-projects',
    type: 'note',
    title: 'Personal Space — шифрование (позже)',
    order: 0,
    content:
      'План на следующий этап:\n- Argon2id для вывода ключа из мастер-пароля\n- XChaCha20-Poly1305 / AES-256-GCM для шифрования дерева заметок и картинок\n- Блокировка по таймауту неактивности',
    createdAt: now - 20 * hour,
    updatedAt: now - 5 * hour,
  },
};
