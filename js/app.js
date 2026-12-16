document.documentElement.classList.add('js');
const sb = supabase.createClient(CONFIG.SUPABASE_URL, CONFIG.SUPABASE_ANON_KEY);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money = n => 'LKR ' + Number(n).toLocaleString('en-LK');

function productCard(p) {
  const imgs = (p.product_images || []).slice().sort((a, b) => (b.is_main - a.is_main) || (a.sort_order - b.sort_order));
  const sale = p.sale_price != null && Number(p.sale_price) < Number(p.regular_price);
  const pct = sale ? Math.round(100 - (p.sale_price / p.regular_price) * 100) : 0;
  const price = sale ? `<s>${money(p.regular_price)}</s><b>${money(p.sale_price)} (-${pct}%)</b>` : money(p.regular_price);
  const sw = (p.product_colours || []).map(c => `<i title="${esc(c.name)}" style="background:${esc(c.hex)}"></i>`).join('');
  return `<a class="card" href="product.html?slug=${encodeURIComponent(p.slug)}"><div class="ph">${sale ? `<span class="tag">-${pct}%</span>` : ''}<span class="qv">View product</span>${
    imgs.slice(0, 2).map(i => `<img loading="lazy" onload="this.classList.add('in')" src="${esc(i.url)}" alt="${esc(p.name)}">`).join('')}</div>
    <div class="nm">${esc(p.name)}</div><div class="pr">${price}</div><div class="sw">${sw}</div></a>`;
}

const skeleton = n => Array(n).fill('<div class="card sk"><div class="ph"></div><div class="l"></div><div class="l"></div></div>').join('');

async function loadProducts({ categorySlug, sort = 'newest', limit = 48 } = {}) {
  let q = sb.from('products')
    .select('id,name,slug,regular_price,sale_price,created_at,category_id,product_colours(name,hex),product_images(url,is_main,sort_order)')
    .eq('status', 'active').limit(limit);
  if (categorySlug) {
    const { data: c } = await sb.from('categories').select('id').eq('slug', categorySlug).maybeSingle();
    if (!c) return [];
    q = q.eq('category_id', c.id);
  }
  const order = { newest: ['created_at', false], low: ['regular_price', true], high: ['regular_price', false], az: ['name', true] }[sort];
  const { data, error } = await q.order(order[0], { ascending: order[1] });
  if (error) throw error;
  return data;
}

const getCart = () => { try { return JSON.parse(localStorage.getItem('cart') || '[]'); } catch { return []; } };
const setCart = c => { localStorage.setItem('cart', JSON.stringify(c)); updCount(); };
const updCount = () => { const n = getCart().reduce((a, i) => a + i.qty, 0); document.querySelectorAll('.cc').forEach(e => e.textContent = n); };

async function initChrome() {
  const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { threshold: 0.1 });
  document.querySelectorAll('.rv').forEach(x => io.observe(x));
  document.querySelector('.acts')?.insertAdjacentHTML('afterbegin', '<a href="cart.html">Cart (<span class="cc">0</span>)</a>'); updCount();
  const [{ data: { session } }, { data: st }, { data: bar }] = await Promise.all([
    sb.auth.getSession(),
    sb.from('website_settings').select('value').eq('key', 'store').maybeSingle(),
    sb.from('banners').select('title').eq('placement', 'announcement').eq('is_active', true).order('sort_order').limit(1)
  ]);
  const hd = document.querySelector('header.nav');
  if (hd && !hd.querySelector('.mb')) {
    hd.insertAdjacentHTML('beforeend', '<button class="mb" aria-label="Menu">Menu</button>');
    hd.querySelector('.mb').onclick = () => hd.classList.toggle('open');
    const sc = () => hd.classList.toggle('sm', scrollY > 40); addEventListener('scroll', sc, { passive: true }); sc();
  }
  const name = st?.value?.name || 'My Store';
  if (!document.querySelector('footer')) document.body.insertAdjacentHTML('beforeend',
    `<footer><div><a class="logo" href="index.html">${esc(name)}</a>Clothing for every day.</div><div><a href="shop.html">Shop all</a><a href="cart.html">Cart</a></div><div><a href="login.html">Account</a></div><small>&copy; ${new Date().getFullYear()} ${esc(name)}</small></footer>`);
  document.querySelectorAll('.logo').forEach(e => e.textContent = name);
  document.title = document.title.replace('{store}', name);
  const b = document.querySelector('.bar'); if (b) b.textContent = bar?.[0]?.title || '';
  const acc = document.querySelector('#acct');
  let adminLink = '', isStaff = false;
  if (session) {
    const { data: rl } = await sb.from('user_roles').select('role_key').eq('user_id', session.user.id);
    if ((rl || []).some(r => r.role_key !== 'distributor')) isStaff = true; adminLink = '<a href="admin.html">Admin</a> &nbsp; ';
  }
  if (acc) acc.innerHTML = session ? adminLink + '<a href="account.html">Account</a> &nbsp; <a href="#" id="out">Log out</a>' : '<a href="login.html">Account</a>';
  if (!document.querySelector('.tabbar')) {
    const f = (location.pathname.split('/').pop() || 'index').replace(/\.html$/, ''), on = n => [].concat(n).includes(f) ? ' class="on"' : '';
    document.body.insertAdjacentHTML('beforeend', `<nav class="tabbar"><a href="index.html"${on('index')}>Home</a><a href="shop.html"${on(['shop', 'product'])}>Shop</a><a href="cart.html"${on(['cart', 'checkout'])}>Cart (<span class="cc">0</span>)</a>${isStaff ? '<a href="admin.html">Admin</a>' : ''}<a href="${session ? 'account.html' : 'login.html'}"${on(['account', 'login'])}>Account</a></nav>`);
    updCount();
  }
  document.querySelector('#out')?.addEventListener('click', async e => { e.preventDefault(); await sb.auth.signOut(); location.reload(); });
}
