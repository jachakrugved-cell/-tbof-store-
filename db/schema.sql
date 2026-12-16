-- Two Brothers India Farms — schema (PostgreSQL 13+)
-- Run with: npm run migrate

create table if not exists categories (
  id          serial primary key,
  slug        text unique not null,
  name        text not null,
  icon        text,
  sort        int default 0
);

create table if not exists products (
  id           serial primary key,
  slug         text unique not null,
  name         text not null,
  category_id  int references categories(id) on delete set null,
  price        numeric(10,2) not null,
  mrp          numeric(10,2) not null,
  weight       text,
  rating       numeric(2,1) default 4.8,
  reviews      int default 0,
  badge        text,                     -- Trending | New Launch | Winter Special | Sale
  tagline      text,                     -- one-line USP under the name
  description  text,
  notes        jsonb default '[]'::jsonb,
  ingredients  text,
  storage      text,
  usage        text,
  concerns     text[] default '{}',      -- low-gi | digestive | immunity | wellness
  stock        int default 100,
  image        text,
  active       boolean default true,
  created_at   timestamptz default now()
);
create index if not exists products_cat_idx on products(category_id);

create table if not exists variants (
  id         serial primary key,
  product_id int references products(id) on delete cascade,
  label      text not null,              -- "1000 ml (Glass Bottle)"
  price      numeric(10,2) not null,
  mrp        numeric(10,2) not null,
  stock      int default 50,
  is_default boolean default false
);
create index if not exists variants_product_idx on variants(product_id);

create table if not exists users (
  id            serial primary key,
  name          text not null,
  email         text unique not null,
  phone         text,
  password_hash text not null,
  role          text not null default 'customer',   -- customer | admin
  created_at    timestamptz default now()
);

create table if not exists addresses (
  id        serial primary key,
  user_id   int references users(id) on delete cascade,
  label     text default 'Home',
  line1     text not null,
  city      text not null,
  state     text,
  pincode   text not null,
  phone     text
);

create table if not exists coupons (
  id           serial primary key,
  code         text unique not null,
  type         text not null,            -- pct | flat
  value        numeric(10,2) not null,
  min_subtotal numeric(10,2) default 0,
  active       boolean default true
);

create table if not exists orders (
  id            serial primary key,
  order_no      text unique not null,
  user_id       int references users(id) on delete set null,
  customer_name text not null,
  phone         text not null,
  email         text not null,
  address       text not null,
  city          text not null,
  state         text,
  pincode       text not null,
  payment       text not null default 'cod',   -- cod | upi | card
  status        text not null default 'pending', -- pending | packed | shipped | delivered | cancelled
  subtotal      numeric(10,2) not null,
  discount      numeric(10,2) default 0,
  shipping      numeric(10,2) default 0,
  total         numeric(10,2) not null,
  coupon        text,
  note          text,
  tax           numeric(10,2) default 0,
  payment_status text not null default 'pending',   -- pending | paid | failed | cancelled | cod
  payment_ref   text,                               -- UPI VPA / reference used to pay
  payment_utr   text unique,                        -- UPI transaction reference (UTR)
  payment_expires_at timestamptz,
  created_at    timestamptz default now()
);
create index if not exists orders_created_idx on orders(created_at desc);

create table if not exists order_items (
  id            serial primary key,
  order_id      int references orders(id) on delete cascade,
  product_id    int references products(id) on delete set null,
  variant_id    int references variants(id) on delete set null,
  name          text not null,
  variant_label text,
  qty           int not null check (qty > 0),
  price         numeric(10,2) not null
);
create index if not exists order_items_order_idx on order_items(order_id);

create table if not exists wishlist (
  user_id    int references users(id) on delete cascade,
  product_id int references products(id) on delete cascade,
  primary key (user_id, product_id)
);

create table if not exists reviews (
  id         serial primary key,
  product_id int references products(id) on delete cascade,
  name       text not null,
  city       text,
  rating     int default 5,
  body       text not null,
  created_at timestamptz default now()
);

create table if not exists email_outbox (
  id         serial primary key,
  to_email   text not null,
  subject    text not null,
  body       text not null,
  status     text not null default 'queued',  -- queued | sent | failed
  error      text,
  created_at timestamptz default now()
);
