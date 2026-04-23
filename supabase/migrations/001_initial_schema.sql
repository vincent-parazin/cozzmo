-- ============================================================
-- COZZMO Initial Schema
-- ============================================================

-- Enable necessary extensions
create extension if not exists "uuid-ossp";
create extension if not exists "postgis"; -- for lat/lng geo queries

-- ============================================================
-- PROFILES (extends auth.users)
-- ============================================================
create type user_role as enum ('student', 'business');

create table public.profiles (
  id              uuid primary key references auth.users(id) on delete cascade,
  email           text not null,
  full_name       text not null default '',
  avatar_url      text,
  role            user_role not null default 'student',
  university      text not null default 'University of Missouri',
  graduation_year integer,
  major           text,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

-- Auto-update updated_at
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- Auto-create profile on auth.users insert
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer as $$
begin
  insert into public.profiles (id, email, full_name, role)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data->>'full_name', ''),
    coalesce((new.raw_user_meta_data->>'role')::user_role, 'student')
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ============================================================
-- BUSINESSES
-- ============================================================
create table public.businesses (
  id              uuid primary key default uuid_generate_v4(),
  owner_id        uuid not null references public.profiles(id) on delete cascade,
  name            text not null,
  description     text,
  address         text not null,
  lat             double precision not null,
  lng             double precision not null,
  category        text not null default 'Other',
  logo_url        text,
  cover_image_url text,
  phone           text,
  website         text,
  is_verified     boolean not null default false,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create trigger businesses_updated_at
  before update on public.businesses
  for each row execute function public.set_updated_at();

create index businesses_owner_id_idx on public.businesses(owner_id);
create index businesses_category_idx on public.businesses(category);

-- ============================================================
-- DEALS
-- ============================================================
create type deal_type as enum ('percent_off', 'fixed_amount', 'bogo', 'free_item', 'custom');

create table public.deals (
  id                   uuid primary key default uuid_generate_v4(),
  business_id          uuid not null references public.businesses(id) on delete cascade,
  title                text not null,
  description          text,
  discount_value       numeric(10,2) not null default 0,
  deal_type            deal_type not null default 'percent_off',
  qr_code              text not null unique default encode(gen_random_bytes(16), 'hex'),
  expires_at           timestamptz,
  is_active            boolean not null default true,
  max_redemptions      integer,
  current_redemptions  integer not null default 0,
  image_url            text,
  terms                text,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now()
);

create trigger deals_updated_at
  before update on public.deals
  for each row execute function public.set_updated_at();

create index deals_business_id_idx on public.deals(business_id);
create index deals_is_active_idx on public.deals(is_active);
create index deals_expires_at_idx on public.deals(expires_at);

-- ============================================================
-- REDEMPTIONS
-- ============================================================
create table public.redemptions (
  id            uuid primary key default uuid_generate_v4(),
  deal_id       uuid not null references public.deals(id) on delete cascade,
  student_id    uuid not null references public.profiles(id) on delete cascade,
  redeemed_at   timestamptz not null default now(),
  qr_scan_code  text not null,
  points_earned integer not null default 10,

  unique (deal_id, student_id) -- one redemption per student per deal
);

create index redemptions_deal_id_idx on public.redemptions(deal_id);
create index redemptions_student_id_idx on public.redemptions(student_id);
create index redemptions_redeemed_at_idx on public.redemptions(redeemed_at);

-- Increment deal redemption count on insert
create or replace function public.increment_deal_redemptions()
returns trigger language plpgsql security definer as $$
begin
  update public.deals
  set current_redemptions = current_redemptions + 1
  where id = new.deal_id;
  return new;
end;
$$;

create trigger on_redemption_created
  after insert on public.redemptions
  for each row execute function public.increment_deal_redemptions();

-- ============================================================
-- CHECK-INS
-- ============================================================
create table public.check_ins (
  id              uuid primary key default uuid_generate_v4(),
  user_id         uuid not null references public.profiles(id) on delete cascade,
  business_id     uuid not null references public.businesses(id) on delete cascade,
  checked_in_at   timestamptz not null default now(),
  lat             double precision not null,
  lng             double precision not null
);

create index check_ins_user_id_idx on public.check_ins(user_id);
create index check_ins_business_id_idx on public.check_ins(business_id);
create index check_ins_checked_in_at_idx on public.check_ins(checked_in_at);

-- ============================================================
-- POSTS (social feed)
-- ============================================================
create table public.posts (
  id          uuid primary key default uuid_generate_v4(),
  user_id     uuid not null references public.profiles(id) on delete cascade,
  business_id uuid references public.businesses(id) on delete set null,
  image_url   text not null,
  caption     text,
  likes_count integer not null default 0,
  created_at  timestamptz not null default now()
);

create index posts_user_id_idx on public.posts(user_id);
create index posts_business_id_idx on public.posts(business_id);
create index posts_created_at_idx on public.posts(created_at desc);

-- ============================================================
-- STREAKS
-- ============================================================
create table public.streaks (
  id                    uuid primary key default uuid_generate_v4(),
  user_id               uuid not null unique references public.profiles(id) on delete cascade,
  current_streak        integer not null default 0,
  longest_streak        integer not null default 0,
  last_redemption_date  date,
  total_redemptions     integer not null default 0,
  total_points          integer not null default 0,
  updated_at            timestamptz not null default now()
);

create index streaks_user_id_idx on public.streaks(user_id);
create index streaks_current_streak_idx on public.streaks(current_streak desc);

-- Auto-create streak row when profile is created
create or replace function public.handle_new_profile_streak()
returns trigger language plpgsql security definer as $$
begin
  if new.role = 'student' then
    insert into public.streaks (user_id) values (new.id);
  end if;
  return new;
end;
$$;

create trigger on_profile_created_streak
  after insert on public.profiles
  for each row execute function public.handle_new_profile_streak();

-- ============================================================
-- REWARDS
-- ============================================================
create type reward_type as enum ('discount', 'free_item', 'badge', 'experience');

create table public.rewards (
  id              uuid primary key default uuid_generate_v4(),
  name            text not null,
  description     text not null,
  points_required integer not null,
  reward_type     reward_type not null default 'discount',
  image_url       text,
  is_active       boolean not null default true,
  created_at      timestamptz not null default now()
);

create index rewards_points_required_idx on public.rewards(points_required);

-- ============================================================
-- USER_REWARDS (earned rewards)
-- ============================================================
create table public.user_rewards (
  id          uuid primary key default uuid_generate_v4(),
  user_id     uuid not null references public.profiles(id) on delete cascade,
  reward_id   uuid not null references public.rewards(id) on delete cascade,
  earned_at   timestamptz not null default now(),
  redeemed    boolean not null default false,
  redeemed_at timestamptz,

  unique (user_id, reward_id)
);

create index user_rewards_user_id_idx on public.user_rewards(user_id);
create index user_rewards_reward_id_idx on public.user_rewards(reward_id);

-- ============================================================
-- ROW LEVEL SECURITY (RLS)
-- ============================================================

-- Enable RLS on all tables
alter table public.profiles      enable row level security;
alter table public.businesses    enable row level security;
alter table public.deals         enable row level security;
alter table public.redemptions   enable row level security;
alter table public.check_ins     enable row level security;
alter table public.posts         enable row level security;
alter table public.streaks       enable row level security;
alter table public.rewards       enable row level security;
alter table public.user_rewards  enable row level security;

-- ---------- PROFILES ----------
create policy "Public profiles are viewable by everyone"
  on public.profiles for select using (true);

create policy "Users can update own profile"
  on public.profiles for update using (auth.uid() = id);

-- ---------- BUSINESSES ----------
create policy "Businesses are viewable by everyone"
  on public.businesses for select using (true);

create policy "Business owners can insert their business"
  on public.businesses for insert with check (auth.uid() = owner_id);

create policy "Business owners can update their business"
  on public.businesses for update using (auth.uid() = owner_id);

create policy "Business owners can delete their business"
  on public.businesses for delete using (auth.uid() = owner_id);

-- ---------- DEALS ----------
create policy "Active deals are viewable by everyone"
  on public.deals for select using (
    is_active = true
    or exists (
      select 1 from public.businesses b
      where b.id = business_id and b.owner_id = auth.uid()
    )
  );

create policy "Business owners can insert deals"
  on public.deals for insert with check (
    exists (
      select 1 from public.businesses b
      where b.id = business_id and b.owner_id = auth.uid()
    )
  );

create policy "Business owners can update their deals"
  on public.deals for update using (
    exists (
      select 1 from public.businesses b
      where b.id = business_id and b.owner_id = auth.uid()
    )
  );

create policy "Business owners can delete their deals"
  on public.deals for delete using (
    exists (
      select 1 from public.businesses b
      where b.id = business_id and b.owner_id = auth.uid()
    )
  );

-- ---------- REDEMPTIONS ----------
create policy "Students can view own redemptions"
  on public.redemptions for select using (
    auth.uid() = student_id
    or exists (
      select 1 from public.deals d
      join public.businesses b on b.id = d.business_id
      where d.id = deal_id and b.owner_id = auth.uid()
    )
  );

create policy "Students can redeem deals"
  on public.redemptions for insert with check (auth.uid() = student_id);

-- ---------- CHECK-INS ----------
create policy "Check-ins are viewable by everyone"
  on public.check_ins for select using (true);

create policy "Users can insert own check-ins"
  on public.check_ins for insert with check (auth.uid() = user_id);

-- ---------- POSTS ----------
create policy "Posts are viewable by everyone"
  on public.posts for select using (true);

create policy "Users can insert own posts"
  on public.posts for insert with check (auth.uid() = user_id);

create policy "Users can delete own posts"
  on public.posts for delete using (auth.uid() = user_id);

-- ---------- STREAKS ----------
create policy "Users can view own streak"
  on public.streaks for select using (auth.uid() = user_id);

create policy "Users can update own streak"
  on public.streaks for update using (auth.uid() = user_id);

-- ---------- REWARDS ----------
create policy "Rewards are viewable by everyone"
  on public.rewards for select using (is_active = true);

-- ---------- USER_REWARDS ----------
create policy "Users can view own rewards"
  on public.user_rewards for select using (auth.uid() = user_id);

create policy "Users can insert own rewards"
  on public.user_rewards for insert with check (auth.uid() = user_id);

create policy "Users can update own rewards"
  on public.user_rewards for update using (auth.uid() = user_id);

-- ============================================================
-- SEED DATA — starter rewards
-- ============================================================
insert into public.rewards (name, description, points_required, reward_type) values
  ('First Redeem Badge',   'Earned your first deal redemption!',       0,   'badge'),
  ('Coffee Discount',      '10% off at any participating coffee shop',  50,  'discount'),
  ('Free Slice',           'One free slice of pizza at El Rancho',      100, 'free_item'),
  ('Weekend Warrior',      'Redeemed 5 deals in one weekend',           150, 'badge'),
  ('Streak Champion',      'Maintained a 7-day streak',                 200, 'badge'),
  ('Campus VIP',           'Exclusive access to VIP campus events',     500, 'experience');
