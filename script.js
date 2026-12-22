// =====================================
// DEVICE FINDER - EXPANDED DATABASE
// INDIA MODELS: 2016–2026
// =====================================

const deviceFinder = $('#deviceFinder');
const phoneBrand = $('#phoneBrand');
const phoneModel = $('#phoneModel');
const deviceMessage = $('#deviceMessage');

// -------------------------------------
// SUPPORTED BRANDS
// -------------------------------------

const phoneBrands = [
  'Apple',
  'Samsung',
  'Motorola',
  'Vivo',
  'Realme',
  'HMD',
  'Infinix',
  'Google',
  'Boltt',
  'Tecno',
  'AI+',
  'Oppo',
  'OnePlus',
  'Poco',
  'Nothing',
  'Lava',
  'Mivi',
  'Redmi',
  'Xiaomi'
];

// -------------------------------------
// PHONE MODELS DATABASE
// -------------------------------------

const phoneModelsByBrand = {

  // ===================================
  // APPLE IPHONE
  // ===================================

  Apple: [
    'iPhone 18 Pro Max',
    'iPhone 18 Pro',
    'iPhone Air',

    'iPhone 17 Pro Max',
    'iPhone 17 Pro',
    'iPhone 17',
    'iPhone 17e',

    'iPhone 16 Pro Max',
    'iPhone 16 Pro',
    'iPhone 16 Plus',
    'iPhone 16',
    'iPhone 16e',

    'iPhone 15 Pro Max',
    'iPhone 15 Pro',
    'iPhone 15 Plus',
    'iPhone 15',

    'iPhone 14 Pro Max',
    'iPhone 14 Pro',
    'iPhone 14 Plus',
    'iPhone 14',

    'iPhone SE (2022)',
    'iPhone 13 Pro Max',
    'iPhone 13 Pro',
    'iPhone 13',
    'iPhone 13 mini',

    'iPhone 12 Pro Max',
    'iPhone 12 Pro',
    'iPhone 12',
    'iPhone 12 mini',

    'iPhone SE (2020)',
    'iPhone 11 Pro Max',
    'iPhone 11 Pro',
    'iPhone 11',

    'iPhone XS Max',
    'iPhone XS',
    'iPhone XR',
    'iPhone X',

    'iPhone 8 Plus',
    'iPhone 8',
    'iPhone 7 Plus',
    'iPhone 7',

    'iPhone SE (2016)',
    'iPhone 6s Plus',
    'iPhone 6s',
    'iPhone 6 Plus',
    'iPhone 6',

    'iPhone 5s',
    'iPhone 5c',
    'iPhone 5'
  ],

  // ===================================
  // SAMSUNG
  // ===================================

  Samsung: [
    'Galaxy S26 Ultra',
    'Galaxy S26+',
    'Galaxy S26',
    'Galaxy Z Fold7',
    'Galaxy Z Flip7',

    'Galaxy S25 Ultra',
    'Galaxy S25+',
    'Galaxy S25',
    'Galaxy S25 Edge',
    'Galaxy Z Fold6',
    'Galaxy Z Flip6',

    'Galaxy S24 Ultra',
    'Galaxy S24+',
    'Galaxy S24',
    'Galaxy S24 FE',
    'Galaxy Z Fold5',
    'Galaxy Z Flip5',

    'Galaxy S23 Ultra',
    'Galaxy S23+',
    'Galaxy S23',
    'Galaxy S23 FE',
    'Galaxy Z Fold4',
    'Galaxy Z Flip4',

    'Galaxy S22 Ultra',
    'Galaxy S22+',
    'Galaxy S22',
    'Galaxy S21 Ultra',
    'Galaxy S21+',
    'Galaxy S21',
    'Galaxy S21 FE',

    'Galaxy S20 Ultra',
    'Galaxy S20+',
    'Galaxy S20',
    'Galaxy S20 FE',

    'Galaxy S10+',
    'Galaxy S10',
    'Galaxy S10e',
    'Galaxy S9+',
    'Galaxy S9',
    'Galaxy S8+',
    'Galaxy S8',

    'Galaxy Note20 Ultra',
    'Galaxy Note20',
    'Galaxy Note10+',
    'Galaxy Note10',
    'Galaxy Note9',
    'Galaxy Note8',

    'Galaxy A90 5G',
    'Galaxy A80',
    'Galaxy A73',
    'Galaxy A72',
    'Galaxy A71',
    'Galaxy A70',
    'Galaxy A55',
    'Galaxy A54',
    'Galaxy A53',
    'Galaxy A52s',
    'Galaxy A52',
    'Galaxy A51',
    'Galaxy A50',
    'Galaxy A36',
    'Galaxy A35',
    'Galaxy A34',
    'Galaxy A33',
    'Galaxy A32',
    'Galaxy A31',
    'Galaxy A30s',
    'Galaxy A30',
    'Galaxy A26',
    'Galaxy A25',
    'Galaxy A24',
    'Galaxy A23',
    'Galaxy A22',
    'Galaxy A21s',
    'Galaxy A20',
    'Galaxy A16',
    'Galaxy A15',
    'Galaxy A14',
    'Galaxy A13',
    'Galaxy A12',
    'Galaxy A11',
    'Galaxy A10',
    'Galaxy A06',
    'Galaxy A05s',
    'Galaxy A05',
    'Galaxy A04s',
    'Galaxy A04',
    'Galaxy A03',
    'Galaxy A02',

    'Galaxy M56',
    'Galaxy M55s',
    'Galaxy M55',
    'Galaxy M54',
    'Galaxy M53',
    'Galaxy M52',
    'Galaxy M51',
    'Galaxy M50s',
    'Galaxy M40',
    'Galaxy M35',
    'Galaxy M34',
    'Galaxy M33',
    'Galaxy M32',
    'Galaxy M31s',
    'Galaxy M31',
    'Galaxy M30s',
    'Galaxy M30',
    'Galaxy M21',
    'Galaxy M20',
    'Galaxy M15',
    'Galaxy M14',
    'Galaxy M13',
    'Galaxy M12',
    'Galaxy M11',
    'Galaxy M10',

    'Galaxy F56',
    'Galaxy F55',
    'Galaxy F54',
    'Galaxy F34',
    'Galaxy F23',
    'Galaxy F22',
    'Galaxy F15',
    'Galaxy F14',
    'Galaxy F13',
    'Galaxy F12',
    'Galaxy F04',

    'Galaxy J8',
    'Galaxy J7 Pro',
    'Galaxy J7 Prime',
    'Galaxy J7',
    'Galaxy J6+',
    'Galaxy J6',
    'Galaxy J4+',
    'Galaxy J4',
    'Galaxy J3',
    'Galaxy J2',
    'Galaxy J1'
  ],

  // ===================================
  // MOTOROLA
  // ===================================

  Motorola: [
    'Motorola Edge 70',
    'Motorola Edge 70 Fusion',
    'Motorola Edge 60 Ultra',
    'Motorola Edge 60 Pro',
    'Motorola Edge 60 Fusion',
    'Motorola Edge 60 Stylus',
    'Motorola Edge 60',

    'Motorola Edge 50 Ultra',
    'Motorola Edge 50 Pro',
    'Motorola Edge 50 Fusion',
    'Motorola Edge 50 Neo',
    'Motorola Edge 50',

    'Motorola Edge 40 Pro',
    'Motorola Edge 40 Neo',
    'Motorola Edge 40',
    'Motorola Edge 30 Ultra',
    'Motorola Edge 30 Fusion',
    'Motorola Edge 30 Neo',
    'Motorola Edge 30',
    'Motorola Edge 20 Pro',
    'Motorola Edge 20 Fusion',
    'Motorola Edge 20',

    'Motorola Razr 60 Ultra',
    'Motorola Razr 60',
    'Motorola Razr 50 Ultra',
    'Motorola Razr 50',
    'Motorola Razr 40 Ultra',
    'Motorola Razr 40',
    'Motorola Razr 5G',
    'Motorola Razr 2019',

    'Moto G96',
    'Moto G86',
    'Moto G85',
    'Moto G75',
    'Moto G73',
    'Moto G72',
    'Moto G71',
    'Moto G70',
    'Moto G64',
    'Moto G62',
    'Moto G60',
    'Moto G55',
    'Moto G54',
    'Moto G53',
    'Moto G52',
    'Moto G51',
    'Moto G50',
    'Moto G45',
    'Moto G42',
    'Moto G40 Fusion',
    'Moto G35',
    'Moto G34',
    'Moto G32',
    'Moto G31',
    'Moto G30',
    'Moto G22',
    'Moto G22',
    'Moto G20',
    'Moto G10 Power',
    'Moto G10',
    'Moto G9 Power',
    'Moto G9 Plus',
    'Moto G9',
    'Moto G8 Plus',
    'Moto G8 Power',
    'Moto G8',
    'Moto G7 Power',
    'Moto G7',
    'Moto G6 Plus',
    'Moto G6',
    'Moto G5 Plus',
    'Moto G5',

    'Moto E40',
    'Moto E32',
    'Moto E30',
    'Moto E22s',
    'Moto E20',
    'Moto E7 Plus',
    'Moto E7',
    'Moto E6s',
    'Moto E6 Plus',
    'Moto E6',
    'Moto E5 Plus',
    'Moto E5',
    'Moto E4 Plus',
    'Moto E4'
  ],

  // ===================================
  // VIVO
  // ===================================

  Vivo: [
    'Vivo X300 Pro',
    'Vivo X300',
    'Vivo X200 Ultra',
    'Vivo X200 Pro',
    'Vivo X200',
    'Vivo X100 Ultra',
    'Vivo X100 Pro',
    'Vivo X100',
    'Vivo X90 Pro+',
    'Vivo X90 Pro',
    'Vivo X90',
    'Vivo X80 Pro',
    'Vivo X80',
    'Vivo X70 Pro+',
    'Vivo X70 Pro',
    'Vivo X70',
    'Vivo X60 Pro+',
    'Vivo X60 Pro',
    'Vivo X60',
    'Vivo X50 Pro+',
    'Vivo X50 Pro',
    'Vivo X50',

    'Vivo V60',
    'Vivo V50',
    'Vivo V40 Pro',
    'Vivo V40',
    'Vivo V40e',
    'Vivo V30 Pro',
    'Vivo V30',
    'Vivo V30e',
    'Vivo V29 Pro',
    'Vivo V29',
    'Vivo V29e',
    'Vivo V27 Pro',
    'Vivo V27',
    'Vivo V27e',
    'Vivo V25 Pro',
    'Vivo V25',
    'Vivo V25e',
    'Vivo V23 Pro',
    'Vivo V23',
    'Vivo V23e',
    'Vivo V21',
    'Vivo V20 Pro',
    'Vivo V20',
    'Vivo V19',
    'Vivo V17 Pro',
    'Vivo V17',
    'Vivo V15 Pro',
    'Vivo V15',
    'Vivo V11 Pro',
    'Vivo V11',
    'Vivo V9',
    'Vivo V7+',
    'Vivo V7',

    'Vivo T4',
    'Vivo T3 Ultra',
    'Vivo T3 Pro',
    'Vivo T3',
    'Vivo T3x',
    'Vivo T2 Pro',
    'Vivo T2',
    'Vivo T2x',
    'Vivo T1 Pro',
    'Vivo T1',
    'Vivo T1x',

    'Vivo Y400',
    'Vivo Y300',
    'Vivo Y200',
    'Vivo Y100',
    'Vivo Y78',
    'Vivo Y77',
    'Vivo Y75',
    'Vivo Y73',
    'Vivo Y72',
    'Vivo Y56',
    'Vivo Y55',
    'Vivo Y53',
    'Vivo Y52',
    'Vivo Y51',
    'Vivo Y50',
    'Vivo Y36',
    'Vivo Y35',
    'Vivo Y33',
    'Vivo Y32',
    'Vivo Y31',
    'Vivo Y30',
    'Vivo Y28',
    'Vivo Y27',
    'Vivo Y22',
    'Vivo Y21',
    'Vivo Y20',
    'Vivo Y19',
    'Vivo Y17',
    'Vivo Y15',
    'Vivo Y12',
    'Vivo Y11',
    'Vivo Y91',
    'Vivo Y81',
    'Vivo Y71',
    'Vivo Y69',
    'Vivo Y66'
  ],

  // ===================================
  // REALME
  // ===================================

  Realme: [
    'Realme GT 8 Pro',
    'Realme GT 7 Pro',
    'Realme GT 7',
    'Realme GT 6',
    'Realme GT 6T',
    'Realme GT 5 Pro',
    'Realme GT 5',
    'Realme GT 3',
    'Realme GT 2 Pro',
    'Realme GT 2',
    'Realme GT Neo 3T',
    'Realme GT Neo 3',
    'Realme GT Neo 2',
    'Realme GT Master Edition',

    'Realme 16 Pro+',
    'Realme 16 Pro',
    'Realme 16',
    'Realme 15 Pro',
    'Realme 15',
    'Realme 14 Pro+',
    'Realme 14 Pro',
    'Realme 14',
    'Realme 13 Pro+',
    'Realme 13 Pro',
    'Realme 13+',
    'Realme 13',
    'Realme 12 Pro+',
    'Realme 12 Pro',
    'Realme 12+',
    'Realme 12',
    'Realme 11 Pro+',
    'Realme 11 Pro',
    'Realme 11',
    'Realme 10 Pro+',
    'Realme 10 Pro',
    'Realme 10',
    'Realme 9 Pro+',
    'Realme 9 Pro',
    'Realme 9',
    'Realme 8 Pro',
    'Realme 8',
    'Realme 7 Pro',
    'Realme 7',
    'Realme 6 Pro',
    'Realme 6',
    'Realme 5 Pro',
    'Realme 5',
    'Realme 3 Pro',
    'Realme 3',
    'Realme 2 Pro',
    'Realme 2',
    'Realme 1',

    'Realme P4 Pro',
    'Realme P4',
    'Realme P3 Ultra',
    'Realme P3 Pro',
    'Realme P3',
    'Realme P2 Pro',
    'Realme P1 Pro',
    'Realme P1',

    'Realme Narzo 80 Pro',
    'Realme Narzo 80',
    'Realme Narzo 70 Pro',
    'Realme Narzo 70',
    'Realme Narzo 70x',
    'Realme Narzo 60 Pro',
    'Realme Narzo 60',
    'Realme Narzo 50 Pro',
    'Realme Narzo 50',
    'Realme Narzo 30 Pro',
    'Realme Narzo 30',
    'Realme Narzo 20 Pro',
    'Realme Narzo 20',
    'Realme Narzo 10',
    'Realme Narzo N65',
    'Realme Narzo N55',
    'Realme Narzo N53',

    'Realme C75',
    'Realme C67',
    'Realme C65',
    'Realme C63',
    'Realme C55',
    'Realme C53',
    'Realme C51',
    'Realme C35',
    'Realme C33',
    'Realme C31',
    'Realme C30',
    'Realme C25',
    'Realme C21',
    'Realme C20',
    'Realme C15',
    'Realme C12',
    'Realme C11',
    'Realme C3',
    'Realme C2'
  ],

  // ===================================
  // HMD / NOKIA
  // ===================================

  HMD: [
    'HMD Skyline',
    'HMD Fusion',
    'HMD Fusion X1',
    'HMD Crest Max',
    'HMD Crest',
    'HMD Pulse Pro',
    'HMD Pulse+',
    'HMD Pulse',
    'HMD Arc',
    'HMD Vibe',

    'Nokia X30',
    'Nokia X20',
    'Nokia X10',
    'Nokia XR21',
    'Nokia XR20',

    'Nokia G60',
    'Nokia G50',
    'Nokia G42',
    'Nokia G21',
    'Nokia G20',
    'Nokia G11 Plus',
    'Nokia G11',
    'Nokia G10',

    'Nokia 8.3 5G',
    'Nokia 8.1',
    'Nokia 8',
    'Nokia 7.2',
    'Nokia 7.1',
    'Nokia 7 Plus',
    'Nokia 6.2',
    'Nokia 6.1 Plus',
    'Nokia 6.1',
    'Nokia 6',

    'Nokia 5.4',
    'Nokia 5.3',
    'Nokia 5.1 Plus',
    'Nokia 5.1',
    'Nokia 5',

    'Nokia 4.2',
    'Nokia 3.4',
    'Nokia 3.2',
    'Nokia 3.1 Plus',
    'Nokia 3.1',
    'Nokia 3',

    'Nokia 2.4',
    'Nokia 2.3',
    'Nokia 2.2',
    'Nokia 2.1',
    'Nokia 2',

    'Nokia 1.4',
    'Nokia 1 Plus',
    'Nokia 1'
  ],

  // ===================================
  // INFINIX
  // ===================================

  Infinix: [
    'Infinix GT 30 Pro',
    'Infinix GT 30',
    'Infinix GT 20 Pro',
    'Infinix GT 10 Pro',

    'Infinix Note 50 Pro+',
    'Infinix Note 50 Pro',
    'Infinix Note 50',
    'Infinix Note 40 Pro+',
    'Infinix Note 40 Pro',
    'Infinix Note 40',
    'Infinix Note 30 VIP',
    'Infinix Note 30 Pro',
    'Infinix Note 30',
    'Infinix Note 12 Pro',
    'Infinix Note 12',
    'Infinix Note 11 Pro',
    'Infinix Note 11',
    'Infinix Note 10 Pro',
    'Infinix Note 10',
    'Infinix Note 8',
    'Infinix Note 7',

    'Infinix Zero 40',
    'Infinix Zero 30',
    'Infinix Zero 20',
    'Infinix Zero 8',
    'Infinix Zero 5',

    'Infinix Hot 60 Pro+',
    'Infinix Hot 60 Pro',
    'Infinix Hot 60i',
    'Infinix Hot 50 Pro+',
    'Infinix Hot 50 Pro',
    'Infinix Hot 50',
    'Infinix Hot 40 Pro',
    'Infinix Hot 40',
    'Infinix Hot 30 5G',
    'Infinix Hot 30',
    'Infinix Hot 20 5G',
    'Infinix Hot 20',
    'Infinix Hot 12 Pro',
    'Infinix Hot 12',
    'Infinix Hot 11S',
    'Infinix Hot 11',
    'Infinix Hot 10',
    'Infinix Hot 9',
    'Infinix Hot 8',
    'Infinix Hot 7',

    'Infinix Smart 10',
    'Infinix Smart 9',
    'Infinix Smart 8',
    'Infinix Smart 7',
    'Infinix Smart 6',
    'Infinix Smart 5',
    'Infinix Smart 4',
    'Infinix Smart 3'
  ],

  // ===================================
  // GOOGLE PIXEL
  // ===================================

  Google: [
    'Pixel 10 Pro Fold',
    'Pixel 10 Pro XL',
    'Pixel 10 Pro',
    'Pixel 10',
    'Pixel 10a',

    'Pixel 9 Pro Fold',
    'Pixel 9 Pro XL',
    'Pixel 9 Pro',
    'Pixel 9',
    'Pixel 9a',

    'Pixel 8 Pro',
    'Pixel 8',
    'Pixel 8a',

    'Pixel Fold',
    'Pixel 7 Pro',
    'Pixel 7',
    'Pixel 7a',

    'Pixel 6 Pro',
    'Pixel 6',
    'Pixel 6a',

    'Pixel 5a',
    'Pixel 5',

    'Pixel 4 XL',
    'Pixel 4',
    'Pixel 4a 5G',
    'Pixel 4a',

    'Pixel 3 XL',
    'Pixel 3',
    'Pixel 3a XL',
    'Pixel 3a',

    'Pixel 2 XL',
    'Pixel 2',

    'Pixel XL',
    'Pixel'
  ],

  // ===================================
  // BOLTT
  // ===================================

  Boltt: [],

  // ===================================
  // TECNO
  // ===================================

  Tecno: [
    'Tecno Phantom V Fold2',
    'Tecno Phantom V Flip2',
    'Tecno Phantom V Fold',
    'Tecno Phantom V Flip',

    'Tecno Camon 40 Pro',
    'Tecno Camon 40',
    'Tecno Camon 30 Pro',
    'Tecno Camon 30',
    'Tecno Camon 20 Pro',
    'Tecno Camon 20',
    'Tecno Camon 19 Pro',
    'Tecno Camon 19',
    'Tecno Camon 18 Premier',
    'Tecno Camon 18',
    'Tecno Camon 17 Pro',
    'Tecno Camon 17',
    'Tecno Camon 16 Premier',
    'Tecno Camon 16',

    'Tecno Pova 7 Pro',
    'Tecno Pova 7',
    'Tecno Pova 6 Pro',
    'Tecno Pova 6',
    'Tecno Pova 5 Pro',
    'Tecno Pova 5',
    'Tecno Pova 4 Pro',
    'Tecno Pova 4',
    'Tecno Pova 3',
    'Tecno Pova 2',
    'Tecno Pova',

    'Tecno Spark 30 Pro',
    'Tecno Spark 30',
    'Tecno Spark 20 Pro',
    'Tecno Spark 20',
    'Tecno Spark 10 Pro',
    'Tecno Spark 10',
    'Tecno Spark 9 Pro',
    'Tecno Spark 9',
    'Tecno Spark 8 Pro',
    'Tecno Spark 8',
    'Tecno Spark 7 Pro',
    'Tecno Spark 7',
    'Tecno Spark 6',
    'Tecno Spark 5',
    'Tecno Spark 4',
    'Tecno Spark 3',

    'Tecno Pop 9',
    'Tecno Pop 8',
    'Tecno Pop 7',
    'Tecno Pop 6',
    'Tecno Pop 5',
    'Tecno Pop 4'
  ],

  // ===================================
  // AI+
  // ===================================

  'AI+': [
    'AI+ Nova 5G',
    'AI+ Nova 4G'
  ],

  // ===================================
  // OPPO
  // ===================================

  Oppo: [
    'Oppo Find X9 Pro',
    'Oppo Find X9',
    'Oppo Find X8 Pro',
    'Oppo Find X8',
    'Oppo Find X7 Ultra',
    'Oppo Find X7',
    'Oppo Find X6 Pro',
    'Oppo Find X6',
    'Oppo Find X5 Pro',
    'Oppo Find X5',
    'Oppo Find X3 Pro',
    'Oppo Find X2',
    'Oppo Find X',

    'Oppo Reno 14 Pro',
    'Oppo Reno 14',
    'Oppo Reno 13 Pro',
    'Oppo Reno 13',
    'Oppo Reno 12 Pro',
    'Oppo Reno 12',
    'Oppo Reno 11 Pro',
    'Oppo Reno 11',
    'Oppo Reno 10 Pro+',
    'Oppo Reno 10 Pro',
    'Oppo Reno 10',
    'Oppo Reno 8 Pro',
    'Oppo Reno 8',
    'Oppo Reno 7 Pro',
    'Oppo Reno 7',
    'Oppo Reno 6 Pro',
    'Oppo Reno 6',
    'Oppo Reno 5 Pro',
    'Oppo Reno 5',
    'Oppo Reno 4 Pro',
    'Oppo Reno 4',
    'Oppo Reno 3 Pro',
    'Oppo Reno 3',
    'Oppo Reno 2',
    'Oppo Reno',
    'Oppo Reno 2F',
    'Oppo Reno 2Z',

    'Oppo F29 Pro',
    'Oppo F29',
    'Oppo F27 Pro+',
    'Oppo F27',
    'Oppo F25 Pro',
    'Oppo F23',
    'Oppo F21 Pro',
    'Oppo F21s Pro',
    'Oppo F19 Pro+',
    'Oppo F19 Pro',
    'Oppo F19',
    'Oppo F17 Pro',
    'Oppo F17',
    'Oppo F15',
    'Oppo F11 Pro',
    'Oppo F11',
    'Oppo F9 Pro',
    'Oppo F9',
    'Oppo F7',
    'Oppo F5',

    'Oppo A6',
    'Oppo A5 Pro',
    'Oppo A5',
    'Oppo A3 Pro',
    'Oppo A3',
    'Oppo A2 Pro',
    'Oppo A1 Pro',
    'Oppo A98',
    'Oppo A78',
    'Oppo A77s',
    'Oppo A77',
    'Oppo A76',
    'Oppo A74',
    'Oppo A73',
    'Oppo A72',
    'Oppo A57',
    'Oppo A56',
    'Oppo A55',
    'Oppo A54',
    'Oppo A53',
    'Oppo A52',
    'Oppo A31',
    'Oppo A16',
    'Oppo A15',
    'Oppo A12',
    'Oppo A9',
    'Oppo A7',
    'Oppo A5',
    'Oppo A3s'
  ],

  // ===================================
  // ONEPLUS
  // ===================================

  OnePlus: [
    'OnePlus 15',
    'OnePlus 15R',
    'OnePlus 13',
    'OnePlus 13R',
    'OnePlus 13s',
    'OnePlus 12',
    'OnePlus 12R',
    'OnePlus 11',
    'OnePlus 11R',
    'OnePlus 10 Pro',
    'OnePlus 10T',
    'OnePlus 10R',
    'OnePlus 9 Pro',
    'OnePlus 9',
    'OnePlus 9R',
    'OnePlus 9RT',
    'OnePlus 8 Pro',
    'OnePlus 8T',
    'OnePlus 8',
    'OnePlus 7T Pro',
    'OnePlus 7T',
    'OnePlus 7 Pro',
    'OnePlus 7',
    'OnePlus 6T',
    'OnePlus 6',
    'OnePlus 5T',
    'OnePlus 5',
    'OnePlus 3T',
    'OnePlus 3',

    'OnePlus Nord 6',
    'OnePlus Nord 5',
    'OnePlus Nord 4',
    'OnePlus Nord 3',
    'OnePlus Nord 2T',
    'OnePlus Nord 2',
    'OnePlus Nord CE5',
    'OnePlus Nord CE4',
    'OnePlus Nord CE4 Lite',
    'OnePlus Nord CE3',
    'OnePlus Nord CE 3 Lite',
    'OnePlus Nord CE 2',
    'OnePlus Nord CE 2 Lite',
    'OnePlus Nord CE',
    'OnePlus Nord N30',
    'OnePlus Nord N20',
    'OnePlus Nord N10',
    'OnePlus Nord N100'
  ],

  // ===================================
  // POCO
  // ===================================

  Poco: [
    'Poco F8 Ultra',
    'Poco F8 Pro',
    'Poco F7 Ultra',
    'Poco F7 Pro',
    'Poco F7',
    'Poco F6 Pro',
    'Poco F6',
    'Poco F5 Pro',
    'Poco F5',
    'Poco F4 GT',
    'Poco F4',
    'Poco F3 GT',
    'Poco F3',
    'Poco F2 Pro',
    'Poco F1',

    'Poco X8 Pro Max',
    'Poco X8 Pro',
    'Poco X7 Pro',
    'Poco X7',
    'Poco X6 Pro',
    'Poco X6',
    'Poco X5 Pro',
    'Poco X5',
    'Poco X4 Pro',
    'Poco X4 GT',
    'Poco X3 Pro',
    'Poco X3',
    'Poco X2',

    'Poco M8',
    'Poco M7 Pro',
    'Poco M7',
    'Poco M6 Pro',
    'Poco M6',
    'Poco M5s',
    'Poco M5',
    'Poco M4 Pro 5G',
    'Poco M4 Pro',
    'Poco M4 5G',
    'Poco M3 Pro',
    'Poco M3',
    'Poco M2 Pro',
    'Poco M2',

    'Poco C85',
    'Poco C75',
    'Poco C65',
    'Poco C55',
    'Poco C51',
    'Poco C50',
    'Poco C40',
    'Poco C31',
    'Poco C3'
  ],

  // ===================================
  // NOTHING / CMF
  // ===================================

  Nothing: [
    'Nothing Phone (4)',
    'Nothing Phone (3)',
    'Nothing Phone (3a) Pro',
    'Nothing Phone (3a)',
    'Nothing Phone (2a) Plus',
    'Nothing Phone (2a)',
    'Nothing Phone (2)',
    'Nothing Phone (1)',

    'CMF Phone 2 Pro',
    'CMF Phone 1'
  ],

  // ===================================
  // LAVA
  // ===================================

  Lava: [
    'Lava Agni 4',
    'Lava Agni 3',
    'Lava Agni 2',
    'Lava Agni 5G',

    'Lava Blaze AMOLED 2',
    'Lava Blaze Curve 5G',
    'Lava Blaze X',
    'Lava Blaze 5G',
    'Lava Blaze 3',
    'Lava Blaze 2',
    'Lava Blaze',

    'Lava Storm Play',
    'Lava Storm 5G',
    'Lava Storm',

    'Lava Yuva 5G',
    'Lava Yuva 3',
    'Lava Yuva 2',
    'Lava Yuva',

    'Lava O3',
    'Lava O2',
    'Lava Z4',
    'Lava Z3',
    'Lava Z2',
    'Lava Z1',

    'Lava Z6',
    'Lava Z2 Max',
    'Lava Z2s',

    'Lava R5',
    'Lava R3',
    'Lava Z92',
    'Lava Z81',
    'Lava Z71',
    'Lava Z62',
    'Lava Z52',
    'Lava Z41'
  ],

  // ===================================
  // MIVI
  // ===================================

  Mivi: [],

  // ===================================
  // REDMI
  // ===================================

  Redmi: [
    'Redmi Note 15 Pro+',
    'Redmi Note 15 Pro',
    'Redmi Note 15',
    'Redmi Note 14 Pro+',
    'Redmi Note 14 Pro',
    'Redmi Note 14',
    'Redmi Note 13 Pro+',
    'Redmi Note 13 Pro',
    'Redmi Note 13',
    'Redmi Note 12 Pro+',
    'Redmi Note 12 Pro',
    'Redmi Note 12',
    'Redmi Note 11 Pro+',
    'Redmi Note 11 Pro',
    'Redmi Note 11',
    'Redmi Note 10 Pro Max',
    'Redmi Note 10 Pro',
    'Redmi Note 10',
    'Redmi Note 9 Pro Max',
    'Redmi Note 9 Pro',
    'Redmi Note 9',
    'Redmi Note 8 Pro',
    'Redmi Note 8',
    'Redmi Note 7 Pro',
    'Redmi Note 7',
    'Redmi Note 6 Pro',
    'Redmi Note 5 Pro',
    'Redmi Note 5',
    'Redmi Note 4',
    'Redmi Note 3',

    'Redmi 15',
    'Redmi 14C',
    'Redmi 13C',
    'Redmi 13',
    'Redmi 12 5G',
    'Redmi 12',
    'Redmi 11 Prime',
    'Redmi 10 Prime',
    'Redmi 10',
    'Redmi 9 Prime',
    'Redmi 9 Power',
    'Redmi 9',
    'Redmi 8',
    'Redmi 7',
    'Redmi 6 Pro',
    'Redmi 6',
    'Redmi 5',
    'Redmi 4',
    'Redmi 3S',

    'Redmi A5',
    'Redmi A4',
    'Redmi A3',
    'Redmi A2+',
    'Redmi A2',
    'Redmi A1+',
    'Redmi A1',

    'Redmi Y3',
    'Redmi Y2',
    'Redmi Y1',
    'Redmi Y1 Lite'
  ],

  // ===================================
  // XIAOMI / MI
  // ===================================

  Xiaomi: [
    'Xiaomi 17 Ultra',
    'Xiaomi 17 Pro Max',
    'Xiaomi 17 Pro',
    'Xiaomi 17',
    'Xiaomi 15 Ultra',
    'Xiaomi 15',
    'Xiaomi 14 Ultra',
    'Xiaomi 14',
    'Xiaomi 13 Pro',
    'Xiaomi 13',
    'Xiaomi 12 Pro',
    'Xiaomi 12',
    'Xiaomi 11T Pro',
    'Xiaomi 11 Lite NE 5G',
    'Xiaomi 11i HyperCharge',
    'Xiaomi 11i',
    'Mi 11 Ultra',
    'Mi 11X Pro',
    'Mi 11X',
    'Mi 10T Pro',
    'Mi 10T',
    'Mi 10',
    'Mi 10i',
    'Mi 9',
    'Mi 8',
    'Mi 6',
    'Mi 5',

    'Xiaomi 14 Civi',
    'Xiaomi 13 Lite',
    'Xiaomi Civi 2',

    'Mi A3',
    'Mi A2',
    'Mi A1',

    'Mi Max 3',
    'Mi Max 2',
    'Mi Max',

    'Mi Mix 3',
    'Mi Mix 2',
    'Mi Mix 2S'
  ]

};

// =====================================
// CREATE / FIND DATALISTS
// =====================================

function getOrCreateDatalist(id) {
  let list = document.getElementById(id);

  if (!list) {
    list = document.createElement('datalist');
    list.id = id;
    document.body.appendChild(list);
  }

  return list;
}

const phoneBrandOptions = getOrCreateDatalist(
  'phoneBrandOptions'
);

const phoneModelOptions = getOrCreateDatalist(
  'phoneModelOptions'
);

// =====================================
// POPULATE BRAND SUGGESTIONS
// =====================================

function updateBrandSuggestions() {
  phoneBrandOptions.innerHTML = phoneBrands
    .map(brand =>
      `<option value="${escapeHTML(brand)}">`
    )
    .join('');
}

// =====================================
// FIND EXACT BRAND
// =====================================

function getSelectedBrand(value) {
  const entered = String(value || '')
    .trim()
    .toLowerCase();

  if (!entered) return null;

  return phoneBrands.find(
    brand => brand.toLowerCase() === entered
  ) || null;
}

// =====================================
// UPDATE MODEL SUGGESTIONS
// =====================================

function updateModelSuggestions(brand) {
  const models = phoneModelsByBrand[brand] || [];

  phoneModelOptions.innerHTML = models
    .map(model =>
      `<option value="${escapeHTML(model)}">`
    )
    .join('');
}

// =====================================
// RESET MODEL FIELD
// =====================================

function resetModelField() {
  if (!phoneModel) return;

  phoneModel.value = '';
  phoneModel.disabled = true;
  phoneModel.placeholder = 'Select brand first';

  phoneModelOptions.innerHTML = '';
}

// =====================================
// ENABLE MODEL FIELD
// =====================================

function enableModelField(brand) {
  if (!phoneModel) return;

  updateModelSuggestions(brand);

  phoneModel.disabled = false;

  phoneModel.placeholder =
    phoneModelsByBrand[brand]?.length
      ? 'Search your phone model'
      : 'Enter your phone model';
}

// =====================================
// BRAND INPUT EVENTS
// =====================================

let previousBrand = '';

function handleBrandInput() {
  if (!phoneBrand || !phoneModel) return;

  const selectedBrand = getSelectedBrand(
    phoneBrand.value
  );

  if (!selectedBrand) {
    previousBrand = '';
    resetModelField();

    if (deviceMessage) {
      deviceMessage.textContent = '';
    }

    return;
  }

  if (selectedBrand !== previousBrand) {
    previousBrand = selectedBrand;

    resetModelField();
    enableModelField(selectedBrand);
  }
}

phoneBrand?.addEventListener(
  'input',
  handleBrandInput
);

phoneBrand?.addEventListener(
  'change',
  handleBrandInput
);

// =====================================
// MODEL INPUT EVENTS
// =====================================

phoneModel?.addEventListener('input', () => {
  if (deviceMessage) {
    deviceMessage.textContent = '';
  }
});

// =====================================
// DEVICE FINDER SUBMISSION
// =====================================

deviceFinder?.addEventListener('submit', event => {
  event.preventDefault();

  const selectedBrand = getSelectedBrand(
    phoneBrand?.value
  );

  const selectedModel = String(
    phoneModel?.value || ''
  ).trim();

  if (!selectedBrand) {
    if (deviceMessage) {
      deviceMessage.textContent =
        'Please select a valid phone brand from the suggestions.';
    }

    phoneBrand?.focus();
    return;
  }

  if (!selectedModel) {
    if (deviceMessage) {
      deviceMessage.textContent =
        'Please enter or select your phone model.';
    }

    phoneModel?.focus();
    return;
  }

  if (deviceMessage) {
    deviceMessage.textContent =
      `Selected device: ${selectedBrand} ${selectedModel}. Please confirm your phone model before ordering.`;
  }
});

// =====================================
// INITIALIZE DEVICE FINDER
// =====================================

function initializeDeviceFinder() {
  if (!phoneBrand || !phoneModel) return;

  phoneBrand.setAttribute(
    'list',
    'phoneBrandOptions'
  );

  phoneModel.setAttribute(
    'list',
    'phoneModelOptions'
  );

  phoneBrand.setAttribute(
    'autocomplete',
    'off'
  );

  phoneModel.setAttribute(
    'autocomplete',
    'off'
  );

  updateBrandSuggestions();

  const initialBrand = getSelectedBrand(
    phoneBrand.value
  );

  if (initialBrand) {
    previousBrand = initialBrand;
    enableModelField(initialBrand);
  } else {
    resetModelField();
  }
}
