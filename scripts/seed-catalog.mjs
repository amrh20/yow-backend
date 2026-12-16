import mongoose from 'mongoose';

const uri = process.env.MONGODB_URI || 'mongodb://localhost:27017/yow-ecommerce';
const PREFIX = 'Seed · ';

const img = (id) =>
  `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&w=900&q=80`;

const now = new Date();
const days = (n) => new Date(now.getTime() + n * 86400000);
const ago = (n) => new Date(now.getTime() - n * 86400000);

function stock(yow, extra = {}) {
  return { yow, amazon: extra.amazon ?? 0, noon: extra.noon ?? 0, jumia: extra.jumia ?? 0 };
}

function media(url, name, thumb = false) {
  return { kind: 'image', name, url, isThumbnail: thumb };
}

function option(label, hex = null) {
  return { _id: new mongoose.Types.ObjectId(), label, hexCode: hex };
}

function group(name, options) {
  return { _id: new mongoose.Types.ObjectId(), name, options };
}

function combo({ sku, mapping, price, cost, available = true, yow = 8 }) {
  return {
    _id: new mongoose.Types.ObjectId(),
    sku,
    skuMapping: mapping,
    price,
    costPrice: cost,
    isAvailable: available,
    stock: stock(yow),
  };
}

const NAMES = [
  'Lina Farouk',
  'Omar Hassan',
  'Nour Adel',
  'Youssef Kamal',
  'Mariam Said',
  'Karim Nabil',
  'Hana Tarek',
  'Salma Ibrahim',
  'Adam Fathy',
  'Dina Magdy',
  'Mostafa Ali',
  'Layla Sherif',
  'Hassan Emad',
  'Farida Adel',
  'Tamer Hosny',
  'Aya Mostafa',
  'Ramy Samir',
  'Nada Khaled',
  'Bassem Lotfy',
  'Jana Wael',
  'Sherif Amin',
  'Malak Hany',
  'Kareem Zaki',
  'Habiba Omar',
];

const COMMENTS = [
  'Solid build and exactly as shown. Delivery was careful.',
  'Color is slightly darker in person, still happy with it.',
  'Comfortable for daily use. Would buy again.',
  'Packaging was fine. One corner had a small scuff.',
  'Great value for the price. Setup took ten minutes.',
  'Looks premium on the photos and in the room.',
  'A bit smaller than I expected, but the finish is nice.',
  'Bought it as a gift. They loved it.',
  'Sturdy legs and the fabric cleans easily.',
  'Took a week to arrive. Product itself is excellent.',
  'Average. Does the job, nothing special.',
  'Not worth the full price. Fine on sale.',
  'The size I picked fit perfectly.',
  'Wish there were more color options.',
  'Five stars for the cushioning.',
  'Returned nothing. Keeping it.',
  'Quietly good. No squeaks after a month.',
  'Photo matches the real product.',
];

await mongoose.connect(uri);
const db = mongoose.connection.db;

const categories = await db.collection('categories').find({ isActive: { $ne: false } }).toArray();
if (categories.length === 0) {
  throw new Error('No categories in the database. Create categories first.');
}
const byName = (needle) =>
  categories.find((category) => category.name.toLowerCase().includes(needle.toLowerCase())) ??
  categories[0];

const home = byName('home');
const kitchen = byName('kitchen');
const cleaning = byName('clean');
const car = byName('car');
const tools = byName('tool');

await db.collection('products').deleteMany({ name: { $regex: `^${PREFIX.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}` } });
await db.collection('customers').deleteMany({ mobileNumber: { $regex: '^01090000' } });
await db.collection('reviews').deleteMany({ comment: { $regex: '^\\[seed\\]' } });

const customers = NAMES.map((fullName, index) => ({
  _id: new mongoose.Types.ObjectId(),
  fullName,
  mobileNumber: `01090000${String(index).padStart(3, '0')}`,
  passwordHash: 'seed-not-a-login',
  refreshTokenHash: null,
  addresses: [],
  cart: [],
  wishlist: [],
  appliedCoupon: null,
  discountAmount: 0,
  createdAt: ago(30),
  updatedAt: ago(30),
}));
await db.collection('customers').insertMany(customers);

const color = (label, hex) => option(label, hex);
const colors = group('Color', [
  color('Mustard', '#F5C542'),
  color('Plum', '#6B4C9A'),
  color('Blush', '#F4A4C0'),
  color('Mint', '#7DCEA0'),
  color('Orange', '#F39C12'),
]);
const sizes = group('Size', ['XS', 'S', 'M', 'L'].map((label) => option(label)));
const lengths = group('Size', ['2 cm', '100 cm', '200 cm'].map((label) => option(label)));
const volumes = group('Volume', ['250 ml', '500 ml', '1 L'].map((label) => option(label)));

function chairCombos() {
  const sizePrice = { XS: 850, S: 950, M: 1100, L: 1350 };
  const colorExtra = {
    Mustard: 0,
    Plum: 80,
    Blush: 120,
    Mint: 50,
    Orange: 150,
  };
  const rows = [];
  for (const tone of colors.options) {
    for (const size of sizes.options) {
      const soldOut = tone.label === 'Orange' && size.label === 'L';
      const price = sizePrice[size.label] + colorExtra[tone.label];
      rows.push(
        combo({
          sku: `SEED-CHAIR-${tone.label}-${size.label}`.toUpperCase(),
          mapping: { Color: tone.label, Size: size.label },
          price,
          cost: Math.round(price * 0.4),
          available: !soldOut,
          yow: soldOut ? 0 : 6,
        }),
      );
    }
  }
  return rows;
}

const products = [
  {
    name: `${PREFIX}Velvet Dining Chair`,
    categoryId: home._id,
    price: 850,
    costPrice: 340,
    description:
      'Channel-tufted velvet dining chair with black metal legs. Every color/size pair has its own price (XS/S cheaper, L premium, Plum/Blush/Orange add extras). Orange L is sold out.',
    isAvailable: true,
    isNewProduct: true,
    isBestSeller: true,
    isOnSale: true,
    saleDiscountType: 'percentage',
    saleDiscountValue: 10,
    saleStartDate: ago(2),
    saleEndDate: days(20),
    isHotDeal: false,
    hotDealDiscountType: 'none',
    hotDealDiscountValue: 0,
    hotDealStartDate: null,
    hotDealEndDate: null,
    fulfillmentType: 'in_house',
    sku: null,
    baseStock: stock(0),
    media: [
      media(img('1592078615290-033ee584e267'), 'chair-1.jpg', true),
      media(img('1506439773649-6e0eb8cfb237'), 'chair-2.jpg'),
      media(img('1567538096630-e0c55bd6374c'), 'chair-3.jpg'),
      media(img('1519947486511-4614e8f1d3c2'), 'chair-4.jpg'),
    ],
    variants: [colors, sizes],
    combinations: chairCombos(),
    createdAt: ago(0.2),
    reviews: { count: 14, bias: 5 },
  },
  {
    name: `${PREFIX}Brass Table Lamp`,
    categoryId: home._id,
    price: 1000,
    costPrice: 350,
    description: 'Single-SKU lamp with no variants, full price, and no reviews yet.',
    isAvailable: true,
    isNewProduct: true,
    isBestSeller: false,
    isOnSale: false,
    saleDiscountType: 'none',
    saleDiscountValue: 0,
    saleStartDate: null,
    saleEndDate: null,
    isHotDeal: false,
    hotDealDiscountType: 'none',
    hotDealDiscountValue: 0,
    hotDealStartDate: null,
    hotDealEndDate: null,
    fulfillmentType: 'in_house',
    sku: 'SEED-LAMP-001',
    baseStock: stock(12),
    media: [media(img('1507473885765-e6ed057f782c'), 'lamp.jpg', true)],
    variants: [],
    combinations: [],
    createdAt: ago(0.4),
    reviews: { count: 0 },
  },
  {
    name: `${PREFIX}Folding Side Chair`,
    categoryId: home._id,
    price: 120,
    costPrice: 40,
    description: 'Low price, no discount, in stock, almost no social proof.',
    isAvailable: true,
    isNewProduct: true,
    isBestSeller: false,
    isOnSale: false,
    saleDiscountType: 'none',
    saleDiscountValue: 0,
    saleStartDate: null,
    saleEndDate: null,
    isHotDeal: false,
    hotDealDiscountType: 'none',
    hotDealDiscountValue: 0,
    hotDealStartDate: null,
    hotDealEndDate: null,
    fulfillmentType: 'in_house',
    sku: 'SEED-FOLD-001',
    baseStock: stock(3),
    media: [media(img('1555041469-a586c61ea9bc'), 'fold.jpg', true)],
    variants: [],
    combinations: [],
    createdAt: ago(0.6),
    reviews: { count: 1, bias: 4 },
  },
  {
    name: `${PREFIX}Hot Deal Floor Mat`,
    categoryId: home._id,
    price: 800,
    costPrice: 200,
    description: 'Hot deal ending tomorrow. Size variants only, mixed stock.',
    isAvailable: true,
    isNewProduct: false,
    isBestSeller: false,
    isOnSale: false,
    saleDiscountType: 'none',
    saleDiscountValue: 0,
    saleStartDate: null,
    saleEndDate: null,
    isHotDeal: true,
    hotDealDiscountType: 'percentage',
    hotDealDiscountValue: 25,
    hotDealStartDate: ago(1),
    hotDealEndDate: days(1),
    fulfillmentType: 'in_house',
    sku: null,
    baseStock: stock(0),
    media: [
      media(img('1556228453-efd6c1ff04f6'), 'mat-1.jpg', true),
      media(img('1615874959474-d609969a20ed'), 'mat-2.jpg'),
    ],
    variants: [lengths],
    combinations: lengths.options.map((size, index) =>
      combo({
        sku: `SEED-MAT-${size.label.replace(/\s/g, '')}`,
        mapping: { Size: size.label },
        price: [450, 800, 1400][index],
        cost: [120, 220, 380][index],
        yow: index === 2 ? 0 : 4,
        available: index !== 2,
      }),
    ),
    createdAt: ago(3),
    reviews: { count: 6, bias: 4 },
  },
  {
    name: `${PREFIX}Citrus Cleaner Set`,
    categoryId: cleaning._id,
    price: 250,
    costPrice: 70,
    description: 'Volume variants with a fixed-amount sale. Each size has its own price.',
    isAvailable: true,
    isNewProduct: false,
    isBestSeller: true,
    isOnSale: true,
    saleDiscountType: 'fixed',
    saleDiscountValue: 40,
    saleStartDate: ago(5),
    saleEndDate: days(15),
    isHotDeal: false,
    hotDealDiscountType: 'none',
    hotDealDiscountValue: 0,
    hotDealStartDate: null,
    hotDealEndDate: null,
    fulfillmentType: 'in_house',
    sku: null,
    baseStock: stock(0),
    media: [media(img('1563453392212-326f5e854473'), 'cleaner.jpg', true)],
    variants: [volumes],
    combinations: volumes.options.map((size, index) =>
      combo({
        sku: `SEED-CLEAN-${index}`,
        mapping: { Volume: size.label },
        price: [150, 280, 420][index],
        cost: [35, 70, 110][index],
        yow: 20,
      }),
    ),
    createdAt: ago(8),
    reviews: { count: 9, bias: 5 },
  },
  {
    name: `${PREFIX}Car Vacuum Mini`,
    categoryId: car._id,
    price: 1499,
    costPrice: 700,
    description: 'Higher price, no variants, out of stock on Yow so the add-to-cart state can be tested.',
    isAvailable: true,
    isNewProduct: false,
    isBestSeller: false,
    isOnSale: true,
    saleDiscountType: 'percentage',
    saleDiscountValue: 15,
    saleStartDate: ago(1),
    saleEndDate: days(10),
    isHotDeal: false,
    hotDealDiscountType: 'none',
    hotDealDiscountValue: 0,
    hotDealStartDate: null,
    hotDealEndDate: null,
    fulfillmentType: 'in_house',
    sku: 'SEED-VAC-001',
    baseStock: stock(0),
    media: [media(img('1558618666-fcd25c85cd64'), 'vacuum.jpg', true)],
    variants: [],
    combinations: [],
    createdAt: ago(12),
    reviews: { count: 4, bias: 3 },
  },
  {
    name: `${PREFIX}Chef Knife Trio`,
    categoryId: kitchen._id,
    price: 2200,
    costPrice: 900,
    description:
      'Kitchen set with a lot of written reviews across the full star range. Use this product to test the reviews tab, breakdown bars, and load more.',
    isAvailable: true,
    isNewProduct: false,
    isBestSeller: true,
    isOnSale: false,
    saleDiscountType: 'none',
    saleDiscountValue: 0,
    saleStartDate: null,
    saleEndDate: null,
    isHotDeal: true,
    hotDealDiscountType: 'fixed',
    hotDealDiscountValue: 300,
    hotDealStartDate: ago(2),
    hotDealEndDate: days(6),
    fulfillmentType: 'in_house',
    sku: 'SEED-KNIFE-001',
    baseStock: stock(9, { amazon: 2 }),
    media: [
      media(img('1593618998160-e34014e67546'), 'knife-1.jpg', true),
      media(img('1566454825481-9c31f5b2b9b8'), 'knife-2.jpg'),
      media(img('1519710164239-da123dc03ef4'), 'knife-3.jpg'),
    ],
    variants: [],
    combinations: [],
    createdAt: ago(20),
    reviews: { count: 22, bias: 0 },
  },
  {
    name: `${PREFIX}Silicone Spatula`,
    categoryId: kitchen._id,
    price: 90,
    costPrice: 20,
    description: 'Cheap add-on with color variants only and a perfect 5.0 from a handful of reviews.',
    isAvailable: true,
    isNewProduct: true,
    isBestSeller: false,
    isOnSale: false,
    saleDiscountType: 'none',
    saleDiscountValue: 0,
    saleStartDate: null,
    saleEndDate: null,
    isHotDeal: false,
    hotDealDiscountType: 'none',
    hotDealDiscountValue: 0,
    hotDealStartDate: null,
    hotDealEndDate: null,
    fulfillmentType: 'in_house',
    sku: null,
    baseStock: stock(0),
    media: [media(img('1556909114-f6e7ad7d3136'), 'spatula.jpg', true)],
    variants: [
      group('Color', [color('Black', '#1B1B1B'), color('White', '#F5F5F5'), color('Red', '#CE0C4E')]),
    ],
    combinations: [
      combo({ sku: 'SEED-SPAT-BLACK', mapping: { Color: 'Black' }, price: 75, cost: 18, yow: 15 }),
      combo({
        sku: 'SEED-SPAT-WHITE',
        mapping: { Color: 'White' },
        price: 90,
        cost: 20,
        yow: 0,
        available: false,
      }),
      combo({ sku: 'SEED-SPAT-RED', mapping: { Color: 'Red' }, price: 110, cost: 25, yow: 15 }),
    ],
    createdAt: ago(1),
    reviews: { count: 5, bias: 5 },
  },
  {
    name: `${PREFIX}Socket Wrench Set`,
    categoryId: tools._id,
    price: 640,
    costPrice: 280,
    description: 'Tools category. Older listing so it stays out of the newest row. Low average rating.',
    isAvailable: true,
    isNewProduct: false,
    isBestSeller: false,
    isOnSale: true,
    saleDiscountType: 'percentage',
    saleDiscountValue: 5,
    saleStartDate: ago(10),
    saleEndDate: days(4),
    isHotDeal: false,
    hotDealDiscountType: 'none',
    hotDealDiscountValue: 0,
    hotDealStartDate: null,
    hotDealEndDate: null,
    fulfillmentType: 'in_house',
    sku: 'SEED-WRENCH-001',
    baseStock: stock(2),
    media: [media(img('1504148455328-c376907d081c'), 'wrench.jpg', true)],
    variants: [],
    combinations: [],
    createdAt: ago(40),
    reviews: { count: 8, bias: 2 },
  },
  {
    name: `${PREFIX}Dash Cam Mount`,
    categoryId: car._id,
    price: 430,
    costPrice: 150,
    description: 'Car accessory with no reviews and a single image. Useful as an empty reviews state.',
    isAvailable: true,
    isNewProduct: false,
    isBestSeller: false,
    isOnSale: false,
    saleDiscountType: 'none',
    saleDiscountValue: 0,
    saleStartDate: null,
    saleEndDate: null,
    isHotDeal: false,
    hotDealDiscountType: 'none',
    hotDealDiscountValue: 0,
    hotDealStartDate: null,
    hotDealEndDate: null,
    fulfillmentType: 'in_house',
    sku: 'SEED-CAM-001',
    baseStock: stock(7),
    media: [media(img('1492144534655-ae79c964c9d7'), 'cam.jpg', true)],
    variants: [],
    combinations: [],
    createdAt: ago(15),
    reviews: { count: 0 },
  },
  {
    name: `${PREFIX}Microfiber Cloth Pack`,
    categoryId: cleaning._id,
    price: 160,
    costPrice: 40,
    description: 'Pack sizes, in stock, moderate rating, and a sale that has already ended so the badge should stay off.',
    isAvailable: true,
    isNewProduct: false,
    isBestSeller: false,
    isOnSale: true,
    saleDiscountType: 'percentage',
    saleDiscountValue: 30,
    saleStartDate: ago(30),
    saleEndDate: ago(2),
    isHotDeal: false,
    hotDealDiscountType: 'none',
    hotDealDiscountValue: 0,
    hotDealStartDate: null,
    hotDealEndDate: null,
    fulfillmentType: 'in_house',
    sku: null,
    baseStock: stock(0),
    media: [media(img('1585421514738-01798e1380e2'), 'cloth.jpg', true)],
    variants: [group('Size', [option('3 pack'), option('6 pack'), option('12 pack')])],
    combinations: ['3 pack', '6 pack', '12 pack'].map((label, index) =>
      combo({
        sku: `SEED-CLOTH-${index}`,
        mapping: { Size: label },
        price: [120, 210, 360][index],
        cost: [30, 55, 90][index],
        yow: 11,
      }),
    ),
    createdAt: ago(18),
    reviews: { count: 3, bias: 3 },
  },
  {
    name: `${PREFIX}Hidden Draft Stool`,
    categoryId: home._id,
    price: 500,
    costPrice: 200,
    description: 'Marked unavailable so it should not appear on the storefront.',
    isAvailable: false,
    isNewProduct: true,
    isBestSeller: false,
    isOnSale: true,
    saleDiscountType: 'percentage',
    saleDiscountValue: 50,
    saleStartDate: ago(1),
    saleEndDate: days(10),
    isHotDeal: false,
    hotDealDiscountType: 'none',
    hotDealDiscountValue: 0,
    hotDealStartDate: null,
    hotDealEndDate: null,
    fulfillmentType: 'in_house',
    sku: 'SEED-HIDDEN-001',
    baseStock: stock(4),
    media: [media(img('1503602642458-232111445657'), 'stool.jpg', true)],
    variants: [],
    combinations: [],
    createdAt: ago(0.1),
    reviews: { count: 0 },
  },
];

const reviews = [];
let customerCursor = 0;

for (const spec of products) {
  const { reviews: reviewPlan, ...doc } = spec;
  const productId = new mongoose.Types.ObjectId();
  const ratings = [];
  for (let i = 0; i < reviewPlan.count; i += 1) {
    const customer = customers[customerCursor % customers.length];
    customerCursor += 1;
    const rating =
      reviewPlan.bias === 0
        ? [5, 5, 4, 4, 3, 5, 2, 1, 5, 4, 3, 5][i % 12]
        : Math.min(5, Math.max(1, reviewPlan.bias + ((i % 3) - 1)));
    ratings.push(rating);
    const withComment = i % 4 !== 3;
    reviews.push({
      product: productId,
      customer: customer._id,
      order: new mongoose.Types.ObjectId(),
      rating,
      comment: withComment ? `[seed] ${COMMENTS[i % COMMENTS.length]}` : '',
      isVisible: true,
      createdAt: ago(i + 1),
      updatedAt: ago(i + 1),
    });
  }
  const average =
    ratings.length === 0
      ? 0
      : Math.round((ratings.reduce((sum, value) => sum + value, 0) / ratings.length) * 10) / 10;
  const commentsCount = reviews.filter(
    (review) => String(review.product) === String(productId) && review.comment,
  ).length;

  await db.collection('products').insertOne({
    ...doc,
    _id: productId,
    averageRating: average,
    reviewsCount: ratings.length,
    commentsCount,
    updatedAt: doc.createdAt,
  });
}

if (reviews.length) {
  await db.collection('reviews').insertMany(reviews);
}

console.log(`Seeded ${products.length} products and ${reviews.length} reviews.`);
await mongoose.disconnect();
