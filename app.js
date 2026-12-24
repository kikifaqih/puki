(() => {
  'use strict';
  const STORAGE_KEY = 'kikiBudget.data.v1';
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const uid = () => (crypto?.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`);
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const dateInZone = (date = new Date(), zone = 'Asia/Jayapura') => {
    const parts = new Intl.DateTimeFormat('en-CA', {timeZone: zone, year:'numeric', month:'2-digit', day:'2-digit'}).formatToParts(date);
    const v = Object.fromEntries(parts.map(p => [p.type,p.value]));
    return `${v.year}-${v.month}-${v.day}`;
  };
  const localDate = () => dateInZone(new Date(), data?.settings?.timezone || 'Asia/Jayapura');
  const currentMonth = () => localDate().slice(0,7);
  const [today] = [dateInZone()];
  const defaultCategories = [
    ['Makanan & Minuman','expense','🍜'],['Transportasi','expense','🚌'],['Kebutuhan Harian','expense','🛒'],['Tagihan','expense','🧾'],['Pendidikan','expense','📚'],['Hiburan','expense','🎮'],['Kesehatan','expense','💊'],['Belanja','expense','🛍️'],['Nongkrong','expense','☕'],['Lain-lain','expense','📦'],
    ['Gaji','income','💼'],['Uang Saku','income','💵'],['Freelance','income','💻'],['Bisnis','income','🏪'],['Bonus','income','🎁'],['Pendapatan Lainnya','income','✨']
  ].map(([name,type,icon]) => ({id:uid(),name,type,icon,builtin:true,active:true}));
  const emptyData = () => ({version:1,accounts:[],transactions:[],categories:defaultCategories.map(c=>({...c})),budgets:[],goals:[],reminders:[],settings:{theme:'light',timezone:'Asia/Jayapura',budgetStartDay:1,hideBalance:false}});
  function loadData(){
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return emptyData();
      const parsed = JSON.parse(raw);
      if (!parsed || parsed.version !== 1) return emptyData();
      return {...emptyData(),...parsed,settings:{...emptyData().settings,...(parsed.settings||{})}};
    } catch (err) { console.warn('Gagal membaca data lokal',err); return emptyData(); }
  }
  let data = loadData();
  let page = 'dashboard';
  let dashboardMonth = currentMonth();
  let txMonth = 'all';
  let txType = 'all';
  let txSearch = '';
  let calendarMonth = currentMonth();
  let calendarSelected = localDate();
  let reportMonth = currentMonth();
  let budgetMonth = currentMonth();
  let categoryFilter = 'all';

  const save = () => {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(data)); }
    catch (err) { toast('Penyimpanan browser penuh atau tidak tersedia. Ekspor cadangan data.', true); console.error(err); }
  };
  const money = n => {
    const amount = Math.round(Number(n)||0);
    if (data.settings.hideBalance) return '••••••';
    return new Intl.NumberFormat('id-ID',{style:'currency',currency:'IDR',maximumFractionDigits:0}).format(amount).replace(/\u00a0/g,' ');
  };
  const number = n => new Intl.NumberFormat('id-ID',{maximumFractionDigits:0}).format(Math.round(Number(n)||0));
  const monthLabel = key => {
    if (!/^\d{4}-\d{2}$/.test(key)) return key;
    const [y,m] = key.split('-').map(Number);
    return new Intl.DateTimeFormat('id-ID',{month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(Date.UTC(y,m-1,1)));
  };
  const dateLabel = value => {
    if (!value) return '';
    const [y,m,d] = value.split('-').map(Number);
    return new Intl.DateTimeFormat('id-ID',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}).format(new Date(Date.UTC(y,m-1,d)));
  };
  const getAccount = id => data.accounts.find(a => a.id === id);
  const getCategory = id => data.categories.find(c => c.id === id);
  const accountBalance = id => {
    const account = getAccount(id); if (!account) return 0;
    return data.transactions.reduce((sum,t) => {
      if (t.type === 'income' && t.accountId === id) return sum + t.amount;
      if (t.type === 'expense' && t.accountId === id) return sum - t.amount;
      if (t.type === 'transfer') {
        if (t.accountId === id) return sum - t.amount;
        if (t.toAccountId === id) return sum + t.amount;
      }
      return sum;
    }, Number(account.initialBalance)||0);
  };
  const allBalance = () => data.accounts.reduce((sum,a) => sum + accountBalance(a.id),0);
  const savingsBalance = () => data.accounts.filter(a => a.type === 'savings' || a.goalId).reduce((sum,a) => sum + accountBalance(a.id),0);
  const inMonth = (t, month) => t.date?.slice(0,7) === month;
  const totals = (month, list = data.transactions) => list.reduce((out,t) => {
    if (!inMonth(t,month)) return out;
    if (t.type === 'income') out.income += t.amount;
    if (t.type === 'expense') out.expense += t.amount;
    return out;
  },{income:0,expense:0,net:0});
  const completeTotals = month => { const t=totals(month); t.net=t.income-t.expense; return t; };
  const expensesByCategory = month => {
    const map = new Map();
    data.transactions.filter(t=>t.type==='expense'&&inMonth(t,month)).forEach(t=>map.set(t.categoryId,(map.get(t.categoryId)||0)+t.amount));
    return [...map.entries()].map(([id,amount])=>({category:getCategory(id),id,amount})).sort((a,b)=>b.amount-a.amount);
  };
  const categorySpent = (categoryId, month) => data.transactions.filter(t=>t.type==='expense'&&t.categoryId===categoryId&&inMonth(t,month)).reduce((s,t)=>s+t.amount,0);
  const accountName = id => getAccount(id)?.name || 'Akun tidak ditemukan';
  const categoryName = id => getCategory(id)?.name || 'Tanpa kategori';
  const iconFor = (t) => t.type==='income'?'↙':t.type==='expense'?'↗':'⇄';
  const transactionSymbol = t => t.type==='transfer'?'⇄':(getCategory(t.categoryId)?.icon || (t.type==='income'?'＋':'−'));
  const fmtMonthInput = key => /^\d{4}-\d{2}$/.test(key) ? key : currentMonth();
  const getMonthTransactions = month => data.transactions.filter(t=>inMonth(t,month));
  const sortedTransactions = list => [...list].sort((a,b)=>(b.date||'').localeCompare(a.date||'')||(b.time||'').localeCompare(a.time||''));
  const safePct = (a,b) => b>0 ? Math.round(a/b*100) : 0;
  const toneForPct = pct => pct>=100?'danger':pct>=80?'warning':'greenbar';
  const statusForPct = pct => pct>=100?'Melewati batas':pct>=80?'Mendekati batas':'Aman';

  function toast(message, error=false){
    const root=$('#toast-root'); const el=document.createElement('div'); el.className='toast'+(error?' error':''); el.textContent=message; root.append(el); setTimeout(()=>el.remove(),3000);
  }
  function setPage(next){ page=next; render(); window.scrollTo({top:0,behavior:'smooth'}); }
  function heading(title, subtitle='', extra=''){
    return `<div class="page-heading"><div><div class="eyebrow">KIKIBUDGET</div><h1 class="page-title">${title}</h1>${subtitle?`<div class="page-subtitle">${subtitle}</div>`:''}</div>${extra}</div>`;
  }
  function emptyState(title,copy,button=''){
    return `<div class="empty-state"><div class="empty-icon">⌁</div><div class="empty-title">${title}</div><div class="empty-copy">${copy}</div>${button?`<div style="margin-top:14px">${button}</div>`:''}</div>`;
  }
  function periodInput(value, action){return `<input class="period-select" type="month" value="${esc(value)}" data-change="${action}" aria-label="Pilih bulan">`;}
  function txRow(t){
    const positive=t.type==='income';
    const title=t.note?.trim() || (t.type==='transfer'?'Transfer antar-akun':categoryName(t.categoryId));
    const sub=t.type==='transfer'?`${accountName(t.accountId)} → ${accountName(t.toAccountId)}`:`${categoryName(t.categoryId)} · ${accountName(t.accountId)}`;
    return `<button class="transaction-item" type="button" data-action="edit-transaction" data-id="${esc(t.id)}" style="width:100%;text-align:left;border-left:0;border-right:0;border-top:0;background:transparent;color:inherit"><span class="transaction-symbol ${positive?'bg-green':t.type==='expense'?'bg-red':'bg-blue'}">${esc(transactionSymbol(t))}</span><span class="transaction-main"><span class="transaction-name">${esc(title)}</span><span class="transaction-meta">${esc(sub)} · ${dateLabel(t.date)}</span></span><span class="transaction-amount ${positive?'green':t.type==='expense'?'red':'blue'}">${positive?'+':t.type==='expense'?'-':''}${money(t.amount)}</span></button>`;
  }
  function smallMetric(label,value,kind,icon,note=''){
    const color=kind==='income'?'green':kind==='expense'?'red':'blue'; const bg=kind==='income'?'bg-green':kind==='expense'?'bg-red':'bg-blue';
    return `<div class="card metric-card"><div class="metric-top"><span class="metric-label">${label}</span><span class="metric-icon ${bg}">${icon}</span></div><div class="metric-value ${color}">${money(value)}</div>${note?`<div class="metric-note">${note}</div>`:''}</div>`;
  }
  function chartSixMonths(month){
    const [y,m]=month.split('-').map(Number); const months=[];
    for(let i=5;i>=0;i--){const d=new Date(Date.UTC(y,m-1-i,1)); months.push(`${d.getUTCFullYear()}-${String(d.getUTCMonth()+1).padStart(2,'0')}`);}
    const values=months.map(key=>({key,...completeTotals(key)})); const max=Math.max(1,...values.flatMap(v=>[v.income,v.expense]));
    return `<div class="bar-chart">${values.map(v=>`<div class="bar-group"><div class="bar income" style="height:${Math.max(2,v.income/max*100)}%" title="Pemasukan ${money(v.income)}"></div><div class="bar expense" style="height:${Math.max(2,v.expense/max*100)}%" title="Pengeluaran ${money(v.expense)}"></div><span class="bar-label">${v.key.slice(5)}</span></div>`).join('')}</div>`;
  }
  function dashboard(){
    const t=completeTotals(dashboardMonth); const recent=sortedTransactions(getMonthTransactions(dashboardMonth)).slice(0,5); const top=expensesByCategory(dashboardMonth).slice(0,4);
    const budgetItems=data.budgets.filter(b=>b.month===dashboardMonth).map(b=>({b,spent:categorySpent(b.categoryId,dashboardMonth)}));
    const totalBudget=budgetItems.reduce((s,x)=>s+x.b.amount,0),totalUsed=budgetItems.reduce((s,x)=>s+x.spent,0);
    return `${heading('Ringkasan','Pantau kondisi keuanganmu.',periodInput(dashboardMonth,'dashboard-month'))}
      <section class="card balance-card"><div class="balance-label">Total saldo seluruh akun</div><div class="balance-amount">${money(allBalance())}</div><div class="balance-foot"><span class="balance-pill">${data.accounts.length} akun terdaftar</span><span class="balance-pill">Tabungan ${money(savingsBalance())}</span></div></section>
      <section class="metric-grid">${smallMetric('Pemasukan',t.income,'income','↙',monthLabel(dashboardMonth))}${smallMetric('Pengeluaran',t.expense,'expense','↗',monthLabel(dashboardMonth))}${smallMetric('Arus kas bersih',t.net,'net','⇄',t.net>=0?'Surplus':'Defisit')}${smallMetric('Total tabungan',savingsBalance(),'net','◎','Saldo akun tabungan')}</section>
      <section class="section card chart-card"><div class="card-title-row"><div><h2 class="card-title">Arus kas</h2><div class="small muted">6 bulan terakhir</div></div><div class="chart-legend"><span><i class="legend-dot" style="background:#8ad5b8"></i>Masuk</span><span><i class="legend-dot" style="background:#6685fa"></i>Keluar</span></div></div>${chartSixMonths(dashboardMonth)}</section>
      <section class="section card"><div class="card-title-row"><h2 class="card-title">Ringkasan anggaran</h2><button class="section-link" data-page="budget">Lihat semua</button></div>${budgetItems.length?`<div class="small muted" style="margin-bottom:9px">${money(totalUsed)} dari ${money(totalBudget)} digunakan</div><div class="progress ${toneForPct(safePct(totalUsed,totalBudget))}"><span style="width:${Math.min(100,safePct(totalUsed,totalBudget))}%"></span></div><div class="small muted" style="margin-top:7px">${Math.max(0,totalBudget-totalUsed)>0?`Sisa ${money(totalBudget-totalUsed)}`:`Anggaran terlampaui ${money(totalUsed-totalBudget)}`}</div>`:emptyState('Belum ada anggaran','Buat anggaran kategori agar pengeluaran lebih terkendali.','<button class="primary-btn" data-action="add-budget">Buat anggaran</button>')}</section>
      <section class="section card"><div class="card-title-row"><h2 class="card-title">Pengeluaran terbesar</h2><button class="section-link" data-page="reports">Analisis</button></div>${top.length?`<div class="category-list">${top.map(x=>`<div class="category-row"><div class="category-symbol">${esc(x.category?.icon||'•')}</div><div><div class="category-name">${esc(x.category?.name||'Kategori dihapus')}</div><div class="progress"><span style="width:${safePct(x.amount,t.expense)}%"></span></div></div><div class="category-amount">${money(x.amount)}</div></div>`).join('')}</div>`:emptyState('Belum ada pengeluaran','Transaksi pengeluaran akan muncul di sini.')}</section>
      <section class="section card"><div class="card-title-row"><h2 class="card-title">Transaksi terbaru</h2><button class="section-link" data-page="transactions">Lihat semua</button></div>${recent.length?`<div class="transaction-list">${recent.map(txRow).join('')}</div>`:emptyState('Belum ada transaksi','Mulai catat pemasukan atau pengeluaran pertamamu.','<button class="primary-btn" data-action="quick-add">＋ Catat transaksi</button>')}</section>
      <section class="section two-col"><button class="card quick-action" data-page="accounts" style="border:1px solid var(--line);text-align:left"><span class="quick-action-icon">▣</span><span>Kelola akun</span></button><button class="card quick-action" data-page="more" style="border:1px solid var(--line);text-align:left"><span class="quick-action-icon">☷</span><span>Menu lainnya</span></button></section>`;
  }
  function transactionsPage(){
    let list=sortedTransactions(data.transactions);
    if(txMonth!=='all') list=list.filter(t=>inMonth(t,txMonth));
    if(txType!=='all') list=list.filter(t=>t.type===txType);
    if(txSearch.trim()) {const q=txSearch.toLowerCase();list=list.filter(t=>(t.note||'').toLowerCase().includes(q)||categoryName(t.categoryId).toLowerCase().includes(q)||accountName(t.accountId).toLowerCase().includes(q));}
    const grouped={}; list.forEach(t=>(grouped[t.date]??=[]).push(t));
    const rows=Object.entries(grouped).map(([date,items])=>`<div class="list-card-row"><div class="small strong muted" style="margin-bottom:3px">${dateLabel(date)}</div><div class="transaction-list">${items.map(txRow).join('')}</div></div>`).join('');
    return `${heading('Transaksi','Semua aktivitas uangmu.','<button class="primary-btn" data-action="quick-add">＋ Tambah</button>')}
      <div class="search-box"><span class="muted">⌕</span><input id="tx-search" type="search" placeholder="Cari transaksi atau kategori..." value="${esc(txSearch)}"></div>
      <div class="filter-row"><button class="chip ${txType==='all'?'active':''}" data-action="filter-tx-type" data-value="all">Semua</button><button class="chip ${txType==='income'?'active':''}" data-action="filter-tx-type" data-value="income">Pemasukan</button><button class="chip ${txType==='expense'?'active':''}" data-action="filter-tx-type" data-value="expense">Pengeluaran</button><button class="chip ${txType==='transfer'?'active':''}" data-action="filter-tx-type" data-value="transfer">Transfer</button></div>
      <div class="filter-row" style="margin-top:5px"><button class="chip ${txMonth==='all'?'active':''}" data-action="filter-tx-month" data-value="all">Semua tanggal</button><button class="chip ${txMonth===currentMonth()?'active':''}" data-action="filter-tx-month" data-value="${currentMonth()}">Bulan ini</button><button class="chip" data-action="pick-tx-month">Pilih bulan</button></div>
      <section class="section card"><div class="card-title-row"><h2 class="card-title">Riwayat transaksi</h2><span class="tag">${list.length} transaksi</span></div>${list.length?`<div class="list-card">${rows}</div>`:emptyState('Transaksi tidak ditemukan','Coba ubah filter atau tambahkan transaksi baru.','<button class="primary-btn" data-action="quick-add">＋ Tambah transaksi</button>')}</section>`;
  }
  function accountsPage(){
    const accounts=data.accounts;
    return `${heading('Akun & Dompet','Kelola tempat penyimpanan uangmu.','<button class="primary-btn" data-action="add-account">＋ Akun</button>')}
      <section class="card"><div class="card-title-row"><h2 class="card-title">Total dana</h2><span class="tag">${accounts.length} akun</span></div><div class="report-big">${money(allBalance())}</div><div class="small muted">Saldo awal ditambah seluruh aktivitas transaksi.</div></section>
      <section class="section card"><div class="card-title-row"><h2 class="card-title">Daftar akun</h2></div>${accounts.length?`<div class="list-card">${accounts.map(a=>`<button class="list-card-row account-card" data-action="edit-account" data-id="${esc(a.id)}" style="background:transparent;border-left:0;border-right:0;border-top:0;width:100%;text-align:left;color:inherit"><span class="account-icon">${a.type==='cash'?'▤':a.type==='bank'?'▥':a.type==='ewallet'?'▣':'◉'}</span><span class="account-main"><span class="account-name">${esc(a.name)}</span><span class="account-type">${esc(accountTypeLabel(a.type))}${a.goalId?' · Akun target tabungan':''}</span></span><span class="account-balance">${money(accountBalance(a.id))}</span></button>`).join('')}</div>`:emptyState('Belum ada akun','Tambahkan akun uang tunai, bank, atau e-wallet agar saldo bisa dihitung.','<button class="primary-btn" data-action="add-account">＋ Tambah akun pertama</button>')}</section>
      <div class="section small muted" style="line-height:1.5">Catatan: saldo akun dihitung dari saldo awal dan transaksi. Transfer hanya memindahkan saldo antar-akun.</div>`;
  }
  function accountTypeLabel(type){return ({cash:'Uang tunai',bank:'Rekening bank',ewallet:'E-wallet',savings:'Tabungan',other:'Lainnya'})[type]||'Akun';}
  function categoriesPage(){
    const items=data.categories.filter(c=>c.active!==false);
    const renderGroup=(type,title,desc,icon)=>{
      const group=items.filter(c=>c.type===type);
      return `<section class="section card"><div class="card-title-row"><div><h2 class="card-title">${title}</h2><div class="small muted">${desc}</div></div><span class="tag">${group.length}</span></div><div class="list-card">${group.length?group.map(c=>`<button class="list-card-row account-card" data-action="edit-category" data-id="${esc(c.id)}" style="background:transparent;border-left:0;border-right:0;border-top:0;width:100%;text-align:left;color:inherit"><span class="category-symbol">${esc(c.icon||'•')}</span><span class="account-main"><span class="account-name">${esc(c.name)}</span><span class="account-type">${c.builtin?'Kategori bawaan':'Kategori khusus'}</span></span><span class="muted">›</span></button>`).join(''):`<div class="empty-state"><div class="empty-title">Belum ada kategori ${title.toLowerCase()}</div><div class="empty-desc">Tambahkan kategori sesuai kebutuhanmu.</div></div>`}</div><button class="secondary-btn full" style="margin-top:12px" data-action="add-category" data-value="${type}">＋ Tambah kategori ${type==='income'?'pemasukan':'pengeluaran'}</button></section>`;
    };
    return `${heading('Kategori','Kategori pemasukan dan pengeluaran dikelola secara terpisah.')}
      ${renderGroup('income','Pemasukan','Sumber uang yang diterima','＋')}
      ${renderGroup('expense','Pengeluaran','Penggunaan uang dan kebutuhan','−')}
      <div class="section small muted" style="line-height:1.5">Setiap kategori memiliki jenis tetap. Kategori pemasukan hanya muncul saat mencatat uang masuk, sedangkan kategori pengeluaran hanya muncul saat mencatat uang keluar. Tekan kategori untuk mengubah nama atau ikonnya.</div>`;
  }
  function budgetPage(){
    const items=data.budgets.filter(b=>b.month===budgetMonth).map(b=>({...b,spent:categorySpent(b.categoryId,budgetMonth)})).sort((a,b)=>b.spent-a.spent);
    const total=items.reduce((s,b)=>s+b.amount,0),spent=items.reduce((s,b)=>s+b.spent,0),pct=safePct(spent,total);
    return `${heading('Budget','Atur batas pengeluaran per kategori.',periodInput(budgetMonth,'budget-month'))}
      <section class="card balance-card"><div class="balance-label">Total anggaran bulan ini</div><div class="balance-amount">${money(total)}</div><div class="balance-foot"><span class="balance-pill">Terpakai ${money(spent)}</span><span class="balance-pill">Sisa ${money(total-spent)}</span></div></section>
      <section class="section card"><div class="card-title-row"><h2 class="card-title">Anggaran per kategori</h2><button class="section-link" data-action="add-budget">＋ Tambah</button></div>${items.length?items.map(b=>{const p=safePct(b.spent,b.amount);return `<div class="budget-item"><div class="budget-head"><div class="budget-left"><span class="category-symbol">${esc(getCategory(b.categoryId)?.icon||'•')}</span><div><div class="budget-title">${esc(categoryName(b.categoryId))}</div><div class="budget-amount">${money(b.spent)} dari ${money(b.amount)}</div></div></div><button class="ghost-btn" data-action="edit-budget" data-id="${esc(b.id)}">${p}% · Ubah</button></div><div class="progress ${toneForPct(p)}"><span style="width:${Math.min(100,p)}%"></span></div><div class="small muted" style="margin-top:6px">${p>=100?`Melebihi anggaran ${money(b.spent-b.amount)}`:`Sisa ${money(b.amount-b.spent)}`} <span style="float:right" class="${p>=100?'red':p>=80?'amber':'green'}">${statusForPct(p)}</span></div></div>`}).join(''):emptyState('Belum ada anggaran','Buat batas pengeluaran untuk kategori yang ingin kamu kendalikan.','<button class="primary-btn" data-action="add-budget">＋ Buat anggaran</button>')}</section>
      <div class="section small muted" style="line-height:1.5">Penggunaan anggaran dihitung dari transaksi pengeluaran pada kategori dan bulan yang sama. Transfer antar-akun tidak masuk hitungan.</div>`;
  }
  function savingsPage(){
    const goals=data.goals.filter(g=>!g.archived);
    return `${heading('Tabungan','Pantau progres tujuan keuanganmu.','<button class="primary-btn" data-action="add-goal">＋ Target</button>')}
      <section class="card"><div class="eyebrow">TOTAL SALDO TABUNGAN</div><div class="report-big">${money(savingsBalance())}</div><div class="small muted">Saldo akun yang ditandai sebagai tabungan dan akun target.</div></section>
      <section class="section"><div class="card-title-row" style="padding:0 2px"><h2 class="card-title">Target keuangan</h2><span class="tag">${goals.length} target</span></div>${goals.length?goals.map(g=>{const bal=accountBalance(g.accountId),p=safePct(bal,g.target);return `<div class="card goal-card" style="margin-top:10px"><div class="goal-top"><span class="goal-emoji">${esc(g.icon||'🎯')}</span><span style="flex:1"><span class="goal-name">${esc(g.name)}</span><span class="goal-date">${g.deadline?`Target ${dateLabel(g.deadline)}`:'Tanpa tenggat'}</span></span><button class="ghost-btn" data-action="edit-goal" data-id="${esc(g.id)}">•••</button></div><div class="goal-numbers"><span class="goal-current">${money(bal)}</span><span class="goal-percent">${p}%</span></div><div class="progress greenbar"><span style="width:${Math.min(100,p)}%"></span></div><div class="row-meta" style="display:flex;justify-content:space-between;margin-top:8px;font-size:10px;color:var(--muted)"><span>Target ${money(g.target)}</span><span>${bal>=g.target?'Target tercapai':`Kurang ${money(g.target-bal)}`}</span></div><button class="secondary-btn full" style="margin-top:14px" data-action="contribute-goal" data-id="${esc(g.id)}">＋ Tambah tabungan</button></div>`}).join(''):emptyState('Belum ada target tabungan','Buat target seperti dana darurat atau pembelian barang.','<button class="primary-btn" data-action="add-goal">＋ Buat target</button>')}</section>
      <div class="section small muted" style="line-height:1.5">Setiap kontribusi memindahkan dana dari akun sumber ke akun khusus target. Dengan begitu, total uang tidak dihitung dua kali.</div>`;
  }
  function reportsPage(){
    const t=completeTotals(reportMonth), cats=expensesByCategory(reportMonth).slice(0,5), trend=chartSixMonths(reportMonth);
    const colors=['#315cf5','#20a77b','#f2ae4b','#a6b3c5','#d77bb2'];
    let cursor=0; const stops=cats.map((c,i)=>{const start=cursor;cursor+=t.expense?c.amount/t.expense*100:0;return `${colors[i%colors.length]} ${start}% ${cursor}%`;});
    const gradient=stops.length?`conic-gradient(${stops.join(',')})`:'conic-gradient(#e9edf2 0 100%)';
    return `${heading('Laporan','Evaluasi arus kas dan pola pengeluaran.',periodInput(reportMonth,'report-month'))}
      <section class="metric-grid">${smallMetric('Pemasukan',t.income,'income','↙')}${smallMetric('Pengeluaran',t.expense,'expense','↗')}</section>
      <section class="section card"><div class="card-title-row"><h2 class="card-title">Arus kas bersih</h2><span class="tag">${monthLabel(reportMonth)}</span></div><div class="report-big ${t.net>=0?'green':'red'}">${t.net<0?'-':''}${money(Math.abs(t.net))}</div><div class="small muted">Pemasukan dikurangi pengeluaran.</div></section>
      <section class="section card"><div class="card-title-row"><h2 class="card-title">Tren 6 bulan</h2></div>${trend}<div class="chart-legend" style="justify-content:center;margin-top:22px"><span><i class="legend-dot" style="background:#8ad5b8"></i>Pemasukan</span><span><i class="legend-dot" style="background:#6685fa"></i>Pengeluaran</span></div></section>
      <section class="section card"><div class="card-title-row"><h2 class="card-title">Pengeluaran per kategori</h2></div>${cats.length?`<div class="donut-wrap"><div class="donut" style="background:${gradient}"><div class="donut-center">${money(t.expense)}<small>Total keluar</small></div></div><div class="donut-legend">${cats.map((c,i)=>`<div class="legend-row"><span class="legend-name"><i class="legend-swatch" style="background:${colors[i%colors.length]}"></i>${esc(c.category?.name||'Lainnya')}</span><b>${safePct(c.amount,t.expense)}%</b></div>`).join('')}</div></div>`:emptyState('Belum ada data pengeluaran','Diagram kategori muncul setelah ada transaksi.')}</section>
      <section class="section card"><div class="card-title-row"><h2 class="card-title">Ekspor laporan</h2></div><div class="small muted" style="margin-bottom:12px">Unduh transaksi untuk periode yang dipilih dalam format CSV.</div><button class="secondary-btn full" data-action="export-csv" data-value="${reportMonth}">↓ Ekspor CSV bulan ini</button></section>`;
  }
  function calendarPage(){
    const [year,month]=calendarMonth.split('-').map(Number); const first=new Date(Date.UTC(year,month-1,1));const firstDow=(first.getUTCDay()+6)%7;const days=new Date(Date.UTC(year,month,0)).getUTCDate();
    const allEvents=[...data.transactions.map(t=>({date:t.date,type:'tx',title:t.note||categoryName(t.categoryId),amount:t.amount,transaction:t})),...data.reminders.map(r=>({date:r.date,type:'reminder',title:r.title,amount:r.amount||0,reminder:r}))];
    const dayNames=['Sen','Sel','Rab','Kam','Jum','Sab','Min'];let cells='';
    dayNames.forEach(d=>cells+=`<div class="calendar-day-name">${d}</div>`);
    for(let i=0;i<firstDow;i++)cells+=`<div class="calendar-date muted-date"></div>`;
    for(let d=1;d<=days;d++){const date=`${year}-${String(month).padStart(2,'0')}-${String(d).padStart(2,'0')}`;const has=allEvents.some(e=>e.date===date);cells+=`<button class="calendar-date ${date===localDate()?'today':''} ${date===calendarSelected?'selected':''} ${has?'has-event':''}" data-action="select-calendar-date" data-value="${date}">${d}</button>`;}
    const selected=allEvents.filter(e=>e.date===calendarSelected);
    return `${heading('Kalender','Lihat aktivitas keuangan berdasarkan tanggal.','<button class="primary-btn" data-action="add-reminder">＋ Jadwal</button>')}
      <section class="card"><div class="calendar-head"><button class="ghost-btn" data-action="calendar-prev">‹</button><div class="calendar-month">${monthLabel(calendarMonth)}</div><button class="ghost-btn" data-action="calendar-next">›</button></div><div class="calendar-grid">${cells}</div></section>
      <section class="section card"><div class="card-title-row"><h2 class="card-title">${dateLabel(calendarSelected)}</h2><span class="tag">${selected.length} aktivitas</span></div>${selected.length?`<div class="transaction-list">${selected.map(e=>e.type==='tx'?txRow(e.transaction):`<div class="transaction-item"><span class="transaction-symbol bg-amber">◷</span><span class="transaction-main"><span class="transaction-name">${esc(e.title)}</span><span class="transaction-meta">Pengingat / jadwal</span></span><span class="transaction-amount">${e.amount?money(e.amount):'—'}</span></div>`).join('')}</div>`:emptyState('Tidak ada aktivitas','Tanggal ini belum memiliki transaksi atau pengingat.')}</section>
      <section class="section card"><div class="card-title-row"><h2 class="card-title">Pengingat mendatang</h2></div>${data.reminders.filter(r=>r.date>=localDate()).sort((a,b)=>a.date.localeCompare(b.date)).slice(0,5).map(r=>`<div class="transaction-item"><span class="transaction-symbol bg-amber">◷</span><span class="transaction-main"><span class="transaction-name">${esc(r.title)}</span><span class="transaction-meta">${dateLabel(r.date)}</span></span><span class="transaction-amount">${r.amount?money(r.amount):''}</span></div>`).join('')||'<div class="small muted">Belum ada pengingat mendatang.</div>'}</section>`;
  }
  function morePage(){
    const links=[['accounts','▣','Akun & Dompet','Kelola saldo tunai, bank, dan e-wallet'],['categories','◇','Kategori','Atur kategori transaksi'],['reports','▥','Laporan','Analisis kondisi keuangan'],['calendar','▦','Kalender','Jadwal dan aktivitas keuangan'],['settings','⚙','Pengaturan','Preferensi dan pencadangan data']];
    return `${heading('Menu lainnya','Semua fitur kikiBudget dalam satu tempat.')}
      <section class="card">${links.map(([p,ic,title,sub])=>`<button class="settings-row" data-page="${p}" style="width:100%;text-align:left;border-left:0;border-right:0;border-top:0;background:transparent;color:inherit"><span class="settings-icon">${ic}</span><span class="settings-content"><span class="settings-title">${title}</span><span class="settings-description">${sub}</span></span><span class="muted">›</span></button>`).join('')}</section>
      <section class="section card"><div class="card-title-row"><h2 class="card-title">Tentang kikiBudget</h2><span class="tag">v1.0</span></div><div class="small muted" style="line-height:1.6">Aplikasi pengelolaan keuangan pribadi. Data disimpan di browser perangkat ini. Buat cadangan secara berkala melalui menu Pengaturan.</div></section>`;
  }
  function settingsPage(){
    return `${heading('Pengaturan','Atur tampilan dan keamanan data.')}
      <section class="card"><div class="card-title-row"><h2 class="card-title">Preferensi aplikasi</h2></div>
        <div class="settings-row"><span class="settings-icon">◐</span><span class="settings-content"><span class="settings-title">Tema gelap</span><span class="settings-description">Sesuaikan tampilan aplikasi.</span></span><button class="switch ${data.settings.theme==='dark'?'on':''}" data-action="toggle-theme" aria-label="Toggle tema"></button></div>
        <div class="settings-row"><span class="settings-icon">Rp</span><span class="settings-content"><span class="settings-title">Mata uang</span><span class="settings-description">Mata uang utama aplikasi.</span></span><span class="tag">IDR</span></div>
        <div class="settings-row"><span class="settings-icon">◷</span><span class="settings-content"><span class="settings-title">Zona waktu</span><span class="settings-description">Dasar tanggal transaksi dan laporan.</span></span><select class="settings-control" data-change="timezone"><option value="Asia/Jayapura" ${data.settings.timezone==='Asia/Jayapura'?'selected':''}>WIT</option><option value="Asia/Makassar" ${data.settings.timezone==='Asia/Makassar'?'selected':''}>WITA</option><option value="Asia/Jakarta" ${data.settings.timezone==='Asia/Jakarta'?'selected':''}>WIB</option></select></div>
        <div class="settings-row"><span class="settings-icon">▦</span><span class="settings-content"><span class="settings-title">Awal periode anggaran</span><span class="settings-description">Tanggal mulai bulan anggaran (versi awal: tanggal 1).</span></span><span class="tag">Tanggal ${data.settings.budgetStartDay||1}</span></div>
        <div class="settings-row"><span class="settings-icon">◉</span><span class="settings-content"><span class="settings-title">Sembunyikan nominal</span><span class="settings-description">Samarkan saldo dan angka keuangan pada layar.</span></span><button class="switch ${data.settings.hideBalance?'on':''}" data-action="toggle-balance" aria-label="Sembunyikan nominal"></button></div>
      </section>
      <section class="section card"><div class="card-title-row"><h2 class="card-title">Data dan pencadangan</h2></div>
        <div class="settings-row"><span class="settings-icon">↓</span><span class="settings-content"><span class="settings-title">Ekspor semua data</span><span class="settings-description">Simpan cadangan lengkap dalam format JSON.</span></span><button class="secondary-btn" data-action="backup-json">Ekspor</button></div>
        <div class="settings-row"><span class="settings-icon">⇩</span><span class="settings-content"><span class="settings-title">Ekspor transaksi CSV</span><span class="settings-description">Buka di Excel atau spreadsheet.</span></span><button class="secondary-btn" data-action="export-csv">Ekspor</button></div>
        <div class="settings-row"><span class="settings-icon">↑</span><span class="settings-content"><span class="settings-title">Pulihkan cadangan</span><span class="settings-description">Impor file JSON dari kikiBudget.</span></span><button class="secondary-btn" data-action="restore-json">Impor</button></div>
      </section>
      <section class="section card"><div class="card-title-row"><h2 class="card-title">Informasi penyimpanan</h2></div><div class="small muted" style="line-height:1.6">Data tersimpan di browser ini menggunakan penyimpanan lokal. Tidak ada akun server, sinkronisasi antarperangkat, atau pemulihan otomatis dari cloud pada versi ini. Jangan menghapus data situs sebelum membuat cadangan.</div></section>`;
  }

  function render(){
    document.documentElement.classList.toggle('dark',data.settings.theme==='dark');
    const main=$('#main');
    const pages={dashboard,transactions:transactionsPage,accounts:accountsPage,categories:categoriesPage,budget:budgetPage,savings:savingsPage,reports:reportsPage,calendar:calendarPage,more:morePage,settings:settingsPage};
    main.innerHTML=(pages[page]||dashboard)();
    $$('.nav-item').forEach(el=>el.classList.toggle('active',el.dataset.page===page));
    if(page==='transactions') {const input=$('#tx-search'); if(input){input.addEventListener('input',e=>{const pos=e.target.selectionStart;txSearch=e.target.value; const y=window.scrollY; render(); const fresh=$('#tx-search');fresh?.focus();fresh?.setSelectionRange(pos,pos);window.scrollTo(0,y);});}}
  }

  function openModal(title, body, submitText='Simpan', formName='generic'){
    $('#modal-root').innerHTML=`<div class="modal-backdrop" data-action="backdrop-close"><section class="modal-sheet" role="dialog" aria-modal="true" aria-label="${esc(title)}"><div class="modal-handle"></div><div class="modal-head"><h2 class="modal-title">${esc(title)}</h2><button class="modal-close" type="button" data-action="close-modal" aria-label="Tutup">×</button></div><form data-form="${formName}">${body}<div class="modal-actions"><button type="button" class="secondary-btn" data-action="close-modal">Batal</button><button type="submit" class="primary-btn">${submitText}</button></div></form></section></div>`;
    const focus=$('input:not([type=hidden]),select', $('#modal-root')); setTimeout(()=>focus?.focus(),80);
  }
  const field=(label,name,value='',type='text',placeholder='')=>`<div class="field"><label for="f-${name}">${label}</label><input class="input" id="f-${name}" name="${name}" type="${type}" value="${esc(value)}" placeholder="${esc(placeholder)}" ${type==='number'?'min="0" step="1"':''}></div>`;
  const selectField=(label,name,options,value='')=>`<div class="field"><label for="f-${name}">${label}</label><select class="select" id="f-${name}" name="${name}">${options.map(o=>`<option value="${esc(o.value)}" ${o.value===value?'selected':''}>${esc(o.label)}</option>`).join('')}</select></div>`;
  const amountField=(value='')=>`<div class="amount-wrap"><label for="f-amount">Nominal transaksi (Rupiah)</label><div class="amount-input-row"><span class="currency-prefix">Rp</span><input class="amount-input" id="f-amount" name="amount" type="number" inputmode="numeric" min="1" step="1" placeholder="0" value="${value?esc(value):''}" required></div></div>`;

  function transactionModal(id=null, initialType='expense'){
    const tx=id?data.transactions.find(t=>t.id===id):null;
    const type=tx?.type||initialType;
    if(!data.accounts.length){toast('Tambahkan akun terlebih dahulu.',true);setPage('accounts');return;}
    const accountOptions=data.accounts.map(a=>({value:a.id,label:`${a.name} · ${money(accountBalance(a.id))}`}));
    const cats=data.categories.filter(c=>c.active!==false&&c.type!=='transfer');
    const txCats=cats.filter(c=>c.type===(type==='income'?'income':'expense')).map(c=>({value:c.id,label:`${c.icon||''} ${c.name}`}));
    const typeTabs=`<div class="type-tabs"><button type="button" class="type-tab ${type==='expense'?'active':''}" data-action="modal-tx-type" data-value="expense">Keluar</button><button type="button" class="type-tab ${type==='income'?'active':''}" data-action="modal-tx-type" data-value="income">Masuk</button><button type="button" class="type-tab ${type==='transfer'?'active':''}" data-action="modal-tx-type" data-value="transfer">Transfer</button></div>`;
    let body=`<input type="hidden" name="id" value="${esc(tx?.id||'')}"><input type="hidden" name="type" value="${type}">${typeTabs}${amountField(tx?.amount||'')}`;
    if(type==='transfer'){
      body+=selectField('Dari akun','accountId',accountOptions,tx?.accountId||accountOptions[0].value);
      body+=selectField('Ke akun','toAccountId',accountOptions.filter(a=>a.value!==(tx?.accountId||accountOptions[0].value)),tx?.toAccountId||accountOptions.find(a=>a.value!==accountOptions[0].value)?.value||'');
    }else{
      body+=selectField('Kategori','categoryId',txCats,tx?.categoryId||txCats[0]?.value||'');
      body+=selectField('Akun','accountId',accountOptions,tx?.accountId||accountOptions[0].value);
    }
    body+=`<div class="form-grid">${field('Tanggal','date',tx?.date||dateInZone(),'date')}${field('Waktu','time',tx?.time||new Intl.DateTimeFormat('en-GB',{timeZone:data.settings.timezone,hour:'2-digit',minute:'2-digit',hour12:false}).format(new Date()),'time')}</div>`;
    body+=field('Catatan (opsional)','note',tx?.note||'','text','Contoh: makan siang, ongkos...');
    body+=selectField('Metode pembayaran','method',[{value:'cash',label:'Tunai'},{value:'debit',label:'Debit'},{value:'transfer',label:'Transfer bank'},{value:'ewallet',label:'E-wallet'},{value:'other',label:'Lainnya'}],tx?.method||'cash');
    if(id) body+=`<button type="button" class="danger-btn full" style="margin-top:4px" data-action="delete-transaction" data-id="${esc(id)}">Hapus transaksi</button>`;
    openModal(tx?'Ubah transaksi':'Tambah transaksi',body,'Simpan transaksi','transaction');
  }
  function accountModal(id=null){
    const a=id?getAccount(id):null;
    const types=[['cash','Uang tunai'],['bank','Rekening bank'],['ewallet','E-wallet'],['savings','Tabungan'],['other','Lainnya']].map(([value,label])=>({value,label}));
    let body=`<input type="hidden" name="id" value="${esc(id||'')}">${field('Nama akun','name',a?.name||'','text','Contoh: BCA, Uang Tunai')}${selectField('Jenis akun','type',types.map(x=>({value:x.value,label:x.label})),a?.type||'cash')}`;
    body+=field('Saldo awal (Rupiah)','initialBalance',a?.initialBalance??0,'number');
    body+=`<div class="field-hint">Saldo awal adalah saldo sebelum transaksi yang dicatat di aplikasi.</div>`;
    if(a?.goalId) body+=`<div class="field-hint">Akun ini terhubung dengan target tabungan. Kelola melalui halaman Tabungan.</div>`;
    else if(a) body+=`<button type="button" class="danger-btn full" style="margin-top:4px" data-action="delete-account" data-id="${esc(id)}">Hapus akun</button>`;
    openModal(a?'Ubah akun':'Tambah akun',body,'Simpan akun','account');
  }
  function categoryModal(id=null, initialType='expense'){
    const c=id?getCategory(id):null;
    const used=c&&(data.transactions.some(t=>t.categoryId===c.id)||data.budgets.some(b=>b.categoryId===c.id));
    const typeOptions=[{value:'expense',label:'Pengeluaran'},{value:'income',label:'Pemasukan'}];
    let body=`<input type="hidden" name="id" value="${esc(id||'')}">${field('Nama kategori','name',c?.name||'','text','Contoh: Makan siang')}${selectField('Jenis kategori','type',typeOptions,c?.type||initialType)}${field('Ikon / emoji','icon',c?.icon||'📌','text','Contoh: 🍜')}`;
    if(used) body+=`<div class="field-hint">Jenis kategori dikunci karena sudah digunakan oleh transaksi atau anggaran. Kamu tetap bisa mengubah nama dan ikonnya.</div>`;
    if(c) body+=`<button type="button" class="danger-btn full" style="margin-top:4px" data-action="delete-category" data-id="${esc(id)}">Hapus kategori</button>`;
    openModal(c?'Ubah kategori':'Tambah kategori',body,'Simpan kategori','category');
  }
  function budgetModal(id=null){
    const b=id?data.budgets.find(x=>x.id===id):null;
    const options=data.categories.filter(c=>c.type==='expense'&&c.active!==false).map(c=>({value:c.id,label:`${c.icon||''} ${c.name}`}));
    if(!options.length){toast('Tambahkan kategori pengeluaran terlebih dahulu.',true);setPage('categories');return;}
    const existing=data.budgets.filter(x=>x.month===budgetMonth&&x.id!==id).map(x=>x.categoryId);
    const choices=options.filter(o=>!existing.includes(o.value)||o.value===b?.categoryId);
    const body=`<input type="hidden" name="id" value="${esc(id||'')}">${selectField('Kategori pengeluaran','categoryId',choices,b?.categoryId||choices[0]?.value)}${field('Batas anggaran (Rupiah)','amount',b?.amount||'','number')}${field('Periode','month',b?.month||budgetMonth,'month')}`;
    openModal(b?'Ubah anggaran':'Buat anggaran',body,'Simpan anggaran','budget');
  }
  function goalModal(id=null){
    const g=id?data.goals.find(x=>x.id===id):null;
    const body=`<input type="hidden" name="id" value="${esc(id||'')}">${field('Nama target','name',g?.name||'','text','Contoh: Dana darurat')}${field('Target dana (Rupiah)','target',g?.target||'','number')}${field('Tenggat (opsional)','deadline',g?.deadline||'','date')}${field('Ikon / emoji','icon',g?.icon||'🎯','text','🎯')}`;
    openModal(g?'Ubah target':'Buat target tabungan',body,'Simpan target','goal');
  }
  function contributionModal(goalId){
    const goal=data.goals.find(g=>g.id===goalId); if(!goal)return;
    const source=data.accounts.filter(a=>a.id!==goal.accountId).map(a=>({value:a.id,label:`${a.name} · ${money(accountBalance(a.id))}`}));
    if(!source.length){toast('Tambahkan akun sumber dana terlebih dahulu.',true);setPage('accounts');return;}
    const body=`<input type="hidden" name="goalId" value="${esc(goalId)}"><div class="card" style="padding:12px;margin-bottom:14px"><div class="small muted">Target tabungan</div><b>${esc(goal.name)}</b><div class="small green" style="margin-top:4px">Saldo saat ini ${money(accountBalance(goal.accountId))}</div></div>${amountField()}${selectField('Ambil dana dari','sourceAccountId',source,source[0].value)}<div class="field-hint">Dana akan dipindahkan ke akun khusus target tabungan. Saldo total seluruh akun tidak berubah.</div>`;
    openModal('Tambah tabungan',body,'Pindahkan dana','contribution');
  }
  function reminderModal(){
    const body=`${field('Nama pengingat','title','','text','Contoh: Bayar internet')}${field('Tanggal','date',dateInZone(),'date')}${field('Nominal (opsional)','amount','','number')}`;
    openModal('Tambah pengingat',body,'Simpan jadwal','reminder');
  }

  function formData(form){return Object.fromEntries(new FormData(form).entries());}
  function validAmount(value){const n=Number(value);return Number.isSafeInteger(n)&&n>0?n:null;}
  function handleForm(form){
    const type=form.dataset.form; const v=formData(form);
    if(type==='transaction'){
      const amount=validAmount(v.amount); if(!amount){toast('Nominal harus berupa bilangan Rupiah lebih dari nol.',true);return;}
      if(!v.date){toast('Tanggal transaksi wajib diisi.',true);return;}
      if(v.type==='transfer'){
        if(!v.accountId||!v.toAccountId||v.accountId===v.toAccountId){toast('Pilih dua akun yang berbeda untuk transfer.',true);return;}
      }else if(!getAccount(v.accountId)||!getCategory(v.categoryId)||getCategory(v.categoryId).type!==(v.type==='income'?'income':'expense')){toast('Pilih akun dan kategori yang sesuai dengan jenis transaksi.',true);return;}
      const record={id:v.id||uid(),type:v.type,amount,date:v.date,time:v.time||'12:00',note:v.note.trim(),accountId:v.accountId,categoryId:v.categoryId||null,toAccountId:v.type==='transfer'?v.toAccountId:null,method:v.method||'other',updatedAt:new Date().toISOString()};
      const idx=data.transactions.findIndex(t=>t.id===record.id); if(idx>=0)data.transactions[idx]=record;else data.transactions.push(record);
      save();closeModal();render();toast(idx>=0?'Transaksi diperbarui.':'Transaksi berhasil dicatat.');return;
    }
    if(type==='account'){
      if(!v.name.trim()){toast('Nama akun wajib diisi.',true);return;}
      const balance=Number(v.initialBalance); if(!Number.isSafeInteger(balance)||balance<0){toast('Saldo awal harus berupa bilangan Rupiah yang tidak negatif.',true);return;}
      const existing=v.id?getAccount(v.id):null;
      const acc={id:v.id||uid(),name:v.name.trim(),type:v.type,initialBalance:balance,goalId:existing?.goalId||null};
      if(existing)data.accounts=data.accounts.map(a=>a.id===existing.id?{...a,...acc}:a);else data.accounts.push(acc);
      save();closeModal();render();toast('Akun berhasil disimpan.');return;
    }
    if(type==='category'){
      if(!v.name.trim()){toast('Nama kategori wajib diisi.',true);return;}
      if(!['income','expense'].includes(v.type)){toast('Jenis kategori tidak valid.',true);return;}
      const existing=v.id?getCategory(v.id):null;
      const used=existing&&(data.transactions.some(t=>t.categoryId===existing.id)||data.budgets.some(b=>b.categoryId===existing.id));
      if(used&&v.type!==existing.type){toast('Jenis kategori tidak dapat diubah karena sudah digunakan.',true);return;}
      const duplicate=data.categories.some(x=>x.id!==v.id&&x.type===v.type&&x.name.trim().toLocaleLowerCase('id-ID')===v.name.trim().toLocaleLowerCase('id-ID')&&x.active!==false);
      if(duplicate){toast('Nama kategori tersebut sudah ada pada kelompok yang sama.',true);return;}
      const c={id:v.id||uid(),name:v.name.trim(),type:v.type,icon:v.icon.trim()||'📌',builtin:false,active:true};
      if(v.id)data.categories=data.categories.map(x=>x.id===v.id?{...x,...c,builtin:x.builtin}:x);else data.categories.push(c);
      save();closeModal();render();toast('Kategori berhasil disimpan.');return;
    }
    if(type==='budget'){
      const amount=validAmount(v.amount);if(!amount){toast('Anggaran harus lebih dari nol.',true);return;}
      if(data.budgets.some(b=>b.month===v.month&&b.categoryId===v.categoryId&&b.id!==v.id)){toast('Anggaran kategori tersebut sudah ada pada periode ini.',true);return;}
      const b={id:v.id||uid(),categoryId:v.categoryId,amount,month:v.month};
      if(v.id)data.budgets=data.budgets.map(x=>x.id===v.id?b:x);else data.budgets.push(b);
      budgetMonth=v.month;save();closeModal();render();toast('Anggaran berhasil disimpan.');return;
    }
    if(type==='goal'){
      const target=validAmount(v.target);if(!v.name.trim()||!target){toast('Nama dan target dana wajib diisi dengan benar.',true);return;}
      const old=v.id?data.goals.find(g=>g.id===v.id):null;
      if(old){old.name=v.name.trim();old.target=target;old.deadline=v.deadline;old.icon=v.icon.trim()||'🎯';const linked=getAccount(old.accountId);if(linked)linked.name=`Tabungan: ${old.name}`;}
      else {const account={id:uid(),name:`Tabungan: ${v.name.trim()}`,type:'savings',initialBalance:0,goalId:null};const goal={id:uid(),name:v.name.trim(),target,deadline:v.deadline,icon:v.icon.trim()||'🎯',accountId:account.id,archived:false};account.goalId=goal.id;data.accounts.push(account);data.goals.push(goal);}
      save();closeModal();render();toast('Target tabungan berhasil disimpan.');return;
    }
    if(type==='contribution'){
      const amount=validAmount(v.amount),goal=data.goals.find(g=>g.id===v.goalId);if(!amount||!goal){toast('Nominal kontribusi tidak valid.',true);return;}
      if(!getAccount(v.sourceAccountId)||v.sourceAccountId===goal.accountId){toast('Akun sumber tidak valid.',true);return;}
      if(accountBalance(v.sourceAccountId)<amount){toast('Saldo akun sumber tidak mencukupi.',true);return;}
      data.transactions.push({id:uid(),type:'transfer',amount,date:localDate(),time:'12:00',note:`Kontribusi: ${goal.name}`,accountId:v.sourceAccountId,toAccountId:goal.accountId,categoryId:null,method:'transfer',goalId:goal.id,updatedAt:new Date().toISOString()});
      save();closeModal();render();toast('Dana berhasil dipindahkan ke target tabungan.');return;
    }
    if(type==='reminder'){
      if(!v.title.trim()||!v.date){toast('Nama dan tanggal pengingat wajib diisi.',true);return;}
      const amount=v.amount?Number(v.amount):0;if(!Number.isSafeInteger(amount)||amount<0){toast('Nominal pengingat tidak valid.',true);return;}
      data.reminders.push({id:uid(),title:v.title.trim(),date:v.date,amount});calendarMonth=v.date.slice(0,7);calendarSelected=v.date;save();closeModal();render();toast('Pengingat berhasil dibuat.');return;
    }
  }
  function closeModal(){$('#modal-root').innerHTML='';}
  function deleteTransaction(id){if(!confirm('Hapus transaksi ini? Saldo dan laporan terkait akan dihitung ulang.'))return;data.transactions=data.transactions.filter(t=>t.id!==id);save();closeModal();render();toast('Transaksi dihapus.');}
  function deleteAccount(id){const a=getAccount(id);if(!a)return;if(data.transactions.some(t=>t.accountId===id||t.toAccountId===id)||data.goals.some(g=>g.accountId===id)){toast('Akun sudah memiliki riwayat atau terhubung dengan target. Akun tidak dapat dihapus.',true);return;}if(!confirm(`Hapus akun ${a.name}? Saldo awal akun ini juga akan dihapus.`))return;data.accounts=data.accounts.filter(x=>x.id!==id);save();closeModal();render();toast('Akun dihapus.');}
  function deleteCategory(id){const used=data.transactions.some(t=>t.categoryId===id)||data.budgets.some(b=>b.categoryId===id);if(used){toast('Kategori sudah digunakan. Ubah kategori transaksi terkait sebelum menghapusnya.',true);return;}if(!confirm('Hapus kategori ini?'))return;data.categories=data.categories.filter(c=>c.id!==id);save();closeModal();render();toast('Kategori dihapus.');}
  function deleteBudget(id){if(!confirm('Hapus anggaran ini?'))return;data.budgets=data.budgets.filter(b=>b.id!==id);save();closeModal();render();toast('Anggaran dihapus.');}
  function exportCSV(month=null){
    const list=sortedTransactions(month?data.transactions.filter(t=>inMonth(t,month)):data.transactions);
    const rows=[['Tanggal','Waktu','Jenis','Nominal_IDR','Kategori','Akun_Sumber','Akun_Tujuan','Catatan','Metode'],...list.map(t=>[t.date,t.time,t.type,t.amount,t.type==='transfer'?'Transfer':categoryName(t.categoryId),accountName(t.accountId),t.type==='transfer'?accountName(t.toAccountId):'',t.note||'',t.method||''])];
    const csv=rows.map(row=>row.map(value=>`"${String(value??'').replace(/"/g,'""')}"`).join(',')).join('\r\n');
    downloadBlob('\ufeff'+csv,`kikiBudget-transaksi${month?'-'+month:''}.csv`,'text/csv;charset=utf-8');toast('File CSV berhasil dibuat.');
  }
  function downloadBlob(content,name,type){const blob=new Blob([content],{type});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);}
  function backupJSON(){const blob=JSON.stringify(data,null,2);downloadBlob(blob,`kikiBudget-backup-${localDate()}.json`,'application/json');toast('Cadangan data berhasil dibuat.');}
  function restoreJSON(){const input=document.createElement('input');input.type='file';input.accept='.json,application/json';input.onchange=()=>{const file=input.files?.[0];if(!file)return;const reader=new FileReader();reader.onload=()=>{try{const parsed=JSON.parse(reader.result);if(parsed.version!==1||!Array.isArray(parsed.accounts)||!Array.isArray(parsed.transactions)||!Array.isArray(parsed.categories))throw new Error('Format tidak dikenali');if(!confirm('Memulihkan cadangan akan mengganti data saat ini. Lanjutkan?'))return;data={...emptyData(),...parsed,settings:{...emptyData().settings,...parsed.settings}};save();setPage('dashboard');toast('Cadangan berhasil dipulihkan.');}catch(e){toast('File cadangan tidak valid atau rusak.',true);}};reader.readAsText(file);};input.click();}

  document.addEventListener('click',event=>{
    const pageButton=event.target.closest('[data-page]');
    if(pageButton){event.preventDefault();setPage(pageButton.dataset.page);return;}
    const el=event.target.closest('[data-action]');if(!el)return;
    const action=el.dataset.action;const id=el.dataset.id;const value=el.dataset.value;
    switch(action){
      case 'quick-add': transactionModal();break;
      case 'close-modal': closeModal();break;
      case 'backdrop-close': if(event.target===el)closeModal();break;
      case 'add-account':accountModal();break;
      case 'edit-account':accountModal(id);break;
      case 'add-category':categoryModal(null,value||'expense');break;
      case 'edit-category':categoryModal(id);break;
      case 'add-budget':budgetModal();break;
      case 'edit-budget':{const b=data.budgets.find(x=>x.id===id);if(!b)return;const c=getCategory(b.categoryId);const body=`<input type="hidden" name="id" value="${esc(id)}">${selectField('Kategori pengeluaran','categoryId',[{value:b.categoryId,label:c?.name||'Kategori'}],b.categoryId)}${field('Batas anggaran (Rupiah)','amount',b.amount,'number')}${field('Periode','month',b.month,'month')}<button type="button" class="danger-btn full" style="margin-top:4px" data-action="delete-budget" data-id="${esc(id)}">Hapus anggaran</button>`;openModal('Ubah anggaran',body,'Simpan anggaran','budget');break;}
      case 'delete-budget':deleteBudget(id);break;
      case 'add-goal':goalModal();break;
      case 'edit-goal':goalModal(id);break;
      case 'contribute-goal':contributionModal(id);break;
      case 'add-reminder':reminderModal();break;
      case 'edit-transaction':transactionModal(id);break;
      case 'delete-transaction':deleteTransaction(id);break;
      case 'delete-account':deleteAccount(id);break;
      case 'delete-category':deleteCategory(id);break;
      case 'filter-tx-type':txType=value;render();break;
      case 'filter-tx-month':txMonth=value;render();break;
      case 'pick-tx-month':{const v=prompt('Masukkan bulan (YYYY-MM)',currentMonth());if(v&&/^\d{4}-\d{2}$/.test(v)){txMonth=v;render();}else if(v)toast('Format bulan harus YYYY-MM.',true);break;}
      case 'category-filter':categoryFilter=value;render();break;
      case 'modal-tx-type':{const form=$('[data-form="transaction"]');const idValue=form?.elements.id.value;const current=formData(form);transactionModal(idValue||null,value);const newForm=$('[data-form="transaction"]');if(newForm&&current.amount)newForm.elements.amount.value=current.amount;if(newForm&&current.note)newForm.elements.note.value=current.note;if(newForm&&current.date)newForm.elements.date.value=current.date;break;}
      case 'toggle-theme':data.settings.theme=data.settings.theme==='dark'?'light':'dark';save();render();break;
      case 'toggle-balance':data.settings.hideBalance=!data.settings.hideBalance;save();render();break;
      case 'backup-json':backupJSON();break;
      case 'export-csv':exportCSV(value||null);break;
      case 'restore-json':restoreJSON();break;
      case 'calendar-prev':{const [y,m]=calendarMonth.split('-').map(Number);const d=new Date(Date.UTC(y,m-2,1));calendarMonth=`${d.getUTCFullYear()}-${String(d.getUTCMonth()+1).padStart(2,'0')}`;render();break;}
      case 'calendar-next':{const [y,m]=calendarMonth.split('-').map(Number);const d=new Date(Date.UTC(y,m,1));calendarMonth=`${d.getUTCFullYear()}-${String(d.getUTCMonth()+1).padStart(2,'0')}`;render();break;}
      case 'select-calendar-date':calendarSelected=value;render();break;
    }
  });
  document.addEventListener('submit',event=>{
    const form=event.target.closest('form[data-form]');if(!form)return;event.preventDefault();handleForm(form);
  });
  document.addEventListener('change',event=>{
    const el=event.target;
    if(el.dataset.change==='dashboard-month'){dashboardMonth=fmtMonthInput(el.value);render();}
    if(el.dataset.change==='budget-month'){budgetMonth=fmtMonthInput(el.value);render();}
    if(el.dataset.change==='report-month'){reportMonth=fmtMonthInput(el.value);render();}
    if(el.dataset.change==='timezone'){data.settings.timezone=el.value;save();render();toast('Zona waktu diperbarui.');}
  });
  if('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('./sw.js').catch(err=>console.warn('Service worker tidak aktif',err));
  render();
})();
