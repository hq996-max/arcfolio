(()=>{'use strict';
const $=s=>document.querySelector(s),storeKey='arcfolio-public-demo-v1',ms=86400000;let selected=null,form=null,reader=null,dirty=false,saving=false,filter='all',query='',previewUrl=null,uploadType=null,uploadContractId=null;
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));const iso=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;const today=()=>iso(new Date());const localDate=s=>{let [y,m,d]=s.split('-').map(Number);return new Date(y,m-1,d,12)};const shift=(s,n)=>{let d=localDate(s);d.setDate(d.getDate()+n);return iso(d)};const diff=(a,b)=>{let utc=s=>{let [y,m,d]=s.split('-').map(Number);return Date.UTC(y,m-1,d)};return Math.round((utc(a)-utc(b))/ms)};const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,8);const nice=s=>s?s.replaceAll('-',' / '):'未设置';


function storedDate(record) {
  const time = new Date(record.time);
  return Number.isNaN(time.getTime()) ? '' : iso(time);
}

let data;
try {
  data = JSON.parse(localStorage.getItem(storeKey));
} catch {}
// Original demo fixtures only. Dates are relative to the visitor's first session.
function sampleWorkspace(){
  const day = today();
  const projects = [
    // title, counterparty alias, category, duration offsets, amount, owner team
    ['年度视觉设计服务','折页创意','服务',-72,48,86400,'设计组'],
    ['工作室场地租赁','青湾空间','租赁',-85,5,48600,'行政组'],
    ['交互原型研究','向量实验室','合作',8,58,32500,'研究组'],
    ['云端渲染资源采购','山岚计算','采购',-18,72,19400,'技术组'],
    ['影像后期制作','拾帧影像','服务',-48,-3,21700,'内容组'],
    ['春季巡展联合策划','纸屿策展','合作',-13,29,63100,'企划组'],
    ['展厅灯光设备租赁','光场工坊','租赁',-20,7,12700,'行政组'],
    ['插画素材授权','涟漪图形','销售',12,192,9600,'设计组'],
    ['季度色彩打样','方格印务','采购',-130,-40,2900,'制作组']
  ];
  return {contracts:projects.map(([name,org,category,start,end,amount,department],i)=>{
    const key=String(i+1).padStart(2,'0');
    const notes=i===0?[
      [-16,'09:00','对照交付清单，确认第一阶段设计稿。'],
      [2,'09:30','核对本期交付物和验收记录，安排阶段款。'],
      [17,'14:00','与设计组确认下一批视觉素材的交付时间。'],
      [41,'10:00','合同还有一周到期，请确认续约安排。']
    ]:[
      [Math.min(end-1,start+2),'09:30','核对项目排期和双方约定的交付内容。'],
      [end-3,'15:00','检查交付清单，确认验收与结算安排。']
    ];
    return {
      id:'af-'+key,number:'AF-0'+key,name,institution:org+'（示例）',
      start:shift(day,start),end:shift(day,end),signedDate:shift(day,start-4),
      category,ourParty:'弧光工作室（示例）',department,amount:String(amount),
      paymentTerms:i%2?'按月结算，双方核对当月明细后付款。':'签约后支付 30%，阶段验收后支付 40%，交付完成后结清余款。',
      description:'公开演示用虚构合同，机构、联系人和金额均为模拟数据。',
      contact:{name:'演示成员 '+key,role:'项目负责人',phone:'000000000'+key},
      archived:i===projects.length-1,files:{},history:[],
      rules:notes.map(([offset,time,message],j)=>({
        id:'af-'+key+'-'+j,kind:'custom',days:0,date:shift(day,offset),
        time,message,enabled:!(i===5&&j===1),recipient:'default',phone:''
      }))
    };
  })};
}
if (!Array.isArray(data?.contracts)) data=sampleWorkspace();
let highlighted = null, agenda = 'planned', drag = null, suppressTimelineClick = null;
let agendaPageContract = null, agendaPages = {planned:1,sent:1};
const agendaPageSize = 4;
let libraryView = 'active', contextContractId = null, contextMenuTrigger = null;

for (const record of data.contracts) {
  record.files ||= {};
  record.rules ||= [];
}
selected = data.contracts.find(record => !record.archived && record.id === (data.lastOpenContract || data.selected))?.id
  || data.contracts.find(record => !record.archived)?.id || null;

const current=()=>data.contracts.find(c=>c.id===selected);function persist(){try{localStorage.setItem(storeKey,JSON.stringify(data));return true}catch{toast('保存失败，请检查浏览器存储空间');return false}}function toast(message){const el=$('#toast');clearTimeout(toast.timer);el.classList.remove('is-visible');el.textContent=message;el.classList.remove('hidden');void el.offsetWidth;el.classList.add('is-visible');toast.timer=setTimeout(()=>{el.classList.add('hidden');el.classList.remove('is-visible')},1550)}
function status(c){let a=diff(c.start,today()),b=diff(c.end,today());return a>0?{kind:'pending',name:'未开始',label:'距开始',days:a}:b>=0?{kind:b>=1&&b<=7?'soon':'active',name:b>=1&&b<=7?'临期':'进行中',label:'距结束',days:b}:{kind:'overdue',name:'已超时',label:'已超时',days:-b}}
const kinds={beforeStart:'开始前',afterStart:'开始后',beforeEnd:'结束前',afterEnd:'结束后',custom:'指定日期'};function ruleDate(r,c){return r.kind==='custom'?r.date:shift(r.kind.includes('Start')?c.start:c.end,(r.kind.startsWith('before')?-1:1)*Number(r.days))}


function startContract() {
  if (saving) return;
  if (dirty) {
    toast('请先保存或取消当前编辑');
    return;
  }
  releaseReader();
  selected = null;
  highlighted = null;
  agenda = 'planned';
  libraryView = 'active';
  filter = 'all';
  query = '';
  $('#search').value = '';
  form = { type:'contractNew' };
  renderList();
  renderWorkspace();
  $('#workspaceScroll').scrollTop = 0;
  $('#contractForm').elements.name.focus();
}



let timelineZoom = 1;
let timelineZoomContract = null;
let timelineZoomAnimation = 0;
const zoomFromControl = value => 1 + 15 * (Math.max(0, Math.min(1000, value)) / 1000) ** 2;
const controlFromZoom = value => Math.sqrt(Math.max(0, (value - 1) / 15)) * 1000;
function animateTimelineZoom(target) {
  cancelAnimationFrame(timelineZoomAnimation);
  const initial = timelineZoom;
  const plot = $('#timelinePlot');
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduced) { layoutTimeline(target); return; }
  const started = performance.now();
  function frame(time) {
    if (plot !== $('#timelinePlot') || drag) return;
    const t = Math.min(1, (time - started) / 420);
    const eased = 1 - (1-t) ** 3;
    layoutTimeline(initial + (target - initial) * eased);
    if (t < 1) timelineZoomAnimation = requestAnimationFrame(frame);
  }
  timelineZoomAnimation = requestAnimationFrame(frame);
}

const timelineInset = 41;
const timelineLaneGap = 33;
const timelineFirstPoint = 19;
// Leave room for the 32px point and its focus outline.
const timelinePointDistance = 36;

// Clip calendar periods to the same day scale used by the SMS points.
function renderCalendarFolio(lower, range, pixelsPerDay) {
  const first = localDate(lower);
  const firstMonth = first.getFullYear() * 12 + first.getMonth();
  const yearStep = Math.max(1, Math.ceil(56 / (365 * pixelsPerDay)));
  const monthStep = [1, 2, 3, 6].find(step => step * 28 * pixelsPerDay >= 51) || 12 * yearStep;
  const bands = [];
  function addBand(step, years) {
    let index = firstMonth - firstMonth % step;
    let from = 0;
    while (from < range) {
      const next = index + step;
      const nextDate = new Date(Math.floor(next / 12), next % 12, 1, 12);
      const to = Math.min(range, diff(iso(nextDate), lower));
      const width = (to - from) * pixelsPerDay;
      const date = from === 0 ? lower : shift(lower, from);
      const january = date.slice(5) === '01-01';
      const year = date.slice(0,4);
      const month = date.slice(5,7);
      const labelSpace = years ? 59 : 50;
      const shortfall = Math.max(0, labelSpace - width);
      const bleedLeft = from === 0 ? Math.min(timelineInset - 3, shortfall) : 0;
      const bleedRight = to === range ? Math.min(timelineInset - 3, shortfall) : 0;
      const span = width + bleedLeft + bleedRight;
      const left = timelineInset + from * pixelsPerDay - bleedLeft;
      let caption = '';
      if (span >= labelSpace - 1) {
        caption = years ? `<b>${year}年</b>` : `<time datetime="${date.slice(0,7)}">${Number(month)}</time>`;
      }
      const classes = [years ? 'folio-year' : 'folio-month'];
      if (january) classes.push('is-turn');
      if (!years && (index / step) % 2) classes.push('is-alternate');
      if (!years && date.endsWith('-01') && !bleedLeft) classes.push('is-month-start');
      if (!years && monthStep > 1) classes.push('is-sampled');
      bands.push(`<div class="${classes.join(' ')}" style="--from:${left}px;--span:${span}px;--bleed-left:${bleedLeft}px;--bleed-right:${bleedRight}px">${caption}</div>`);
      from = to;
      index = next;
    }
  }
  addBand(12 * yearStep, true);
  addBand(monthStep, false);
  $('#timelineFolio').innerHTML = bands.join('');
}

function fitFolioEdges(viewport) {
  const edge = viewport.getBoundingClientRect();
  for (const label of viewport.querySelectorAll('.folio-year b,.folio-month time')) {
    const box = label.getBoundingClientRect();
    label.parentElement.classList.toggle('folio-clipped', box.left < edge.left - 0.5 || box.right > edge.right + 0.5);
  }
}

document.addEventListener('scroll', event => {
  if (event.target.id === 'timelineViewport') fitFolioEdges(event.target);
}, true);

function layoutTimeline(zoom = timelineZoom, anchor = true) {
  const viewport = $('#timelineViewport');
  const plot = $('#timelinePlot');
  if (!viewport || !plot || !viewport.clientWidth) return;
  const board = plot.closest('.dispatch-board');
  const oldWidth = Number(plot.dataset.layoutWidth) || viewport.clientWidth;
  const center = anchor ? (viewport.scrollLeft + viewport.clientWidth / 2) / oldWidth : .5;
  timelineZoom = Math.max(1, Math.min(16, Number(zoom) || 1));
  const width = Math.max(1, Math.round(viewport.clientWidth * timelineZoom));
  const range = Number(plot.dataset.range);
  const lower = plot.dataset.lower;
  const usableWidth = Math.max(1, width - 2 * timelineInset);
  const position = day => `calc(${day / range * 100}% + ${timelineInset - 2 * timelineInset * day / range}px)`;
  board.style.setProperty('--plot-width', width + 'px');
  plot.dataset.layoutWidth = width;
  const milestones = Array.from(plot.querySelectorAll('.dispatch-milestone'));
  const labelEntries = [];
  const milestoneDays = new Set();
  for (const milestone of milestones) {
    const day = diff(milestone.dataset.date,lower);
    milestoneDays.add(day);
    milestone.style.setProperty('--x', position(day));
    const left = timelineInset + day / range * usableWidth - 27.5;
    for (const label of milestone.children) labelEntries.push({label, left});
  }
  const end = labelEntries.find(({label}) => label.matches('.is-end, .is-overdue'));
  const start = labelEntries.find(({label}) => label.matches('.is-start'));
  const todayLabel = labelEntries.find(({label}) => label.matches('.is-today'));
  const startRow = end && start && Math.abs(end.left - start.left) < 73 ? 1 : 0;
  end?.label.style.setProperty('--label-row', 0);
  start?.label.style.setProperty('--label-row', startRow);
  const todayRow = startRow + 1;
  todayLabel?.label.style.setProperty('--label-row', todayRow);
  board.style.setProperty('--track-ticks', `calc(var(--folio-height) + ${31 + todayRow * 21}px)`);
  const lanes = [];
  const points = Array.from(plot.querySelectorAll('.sms-point')).sort((a,b) => a.dataset.date.localeCompare(b.dataset.date));
  for (const point of points) {
    const day = diff(point.dataset.date,lower);
    const x = day / range * usableWidth;
    let lane = lanes.findIndex(last => x - last >= timelinePointDistance);
    if (lane < 0) lane = lanes.length;
    lanes[lane] = x;
    point.style.setProperty('--x', position(day));
    point.style.setProperty('--y', `calc(var(--track-ticks) + ${timelineFirstPoint + lane * timelineLaneGap}px)`);
  }
  board.style.setProperty('--events-height', (Math.max(1, lanes.length) * timelineLaneGap + 6) + 'px');
  const tickContainer = $('#timelineTicks');
  const pixelsPerDay = usableWidth / range;
  renderCalendarFolio(lower, range, pixelsPerDay);
  const transition = Math.max(0, Math.min(1, (pixelsPerDay - 12) / 8));

  const ticks = [];
  const topLabels = [end, startRow === 0 ? start : null].filter(Boolean);
  const labelStep = [1, 2, 5, 10, 15, 20, 30, 60, 90, 180, 365].find(n => n * pixelsPerDay >= 95) || Math.ceil(95 / pixelsPerDay / 365) * 365;
  const firstDay = diff(lower, '1970-01-01');
  function addTicks(step, daily) {
    const showLabels = daily ? transition >= .5 : transition < .5;
    for (let day = 0; day <= range; day++) {
      const date = shift(lower, day);
      const dayOfMonth = Number(date.slice(8));
      const absoluteDay = firstDay + day;
      if (!daily && absoluteDay % 5 !== 0 && absoluteDay % labelStep !== 0) continue;
      const opacity = daily ? Math.max(0, Math.min(1, (transition - ((dayOfMonth - 1) % 5) * .06) / .76)) : 1 - transition;
      if (opacity <= 0) continue;
      const left = timelineInset + day * pixelsPerDay - 23;
      const right = left + 46;
      const hasRoom = right <= width && topLabels.every(item => right + 8 <= item.left || left >= item.left + 75);
      const showDate = showLabels && pixelsPerDay >= 6 && hasRoom && absoluteDay % labelStep === 0;
      const atMilestone = milestoneDays.has(day);
      if (atMilestone && !showDate) continue;
      const label = showDate ? `<span>${compactDate(date)}</span>` : '';
      ticks.push(`<div class="dispatch-tick${showDate ? ' is-major' : ''}${atMilestone ? ' at-milestone' : ''}" style="--x:${position(day)};--tick-opacity:${opacity}">${label}</div>`);
    }
  }
  if (transition < 1) addTicks(5, false);
  if (transition > 0) addTicks(1, true);
  tickContainer.innerHTML = ticks.join('');
  const slider = $('#timelineZoom');
  if (slider) { slider.value = String(Math.round(controlFromZoom(timelineZoom))); slider.setAttribute('aria-valuetext', timelineZoom === 1 ? '全部日期' : `放大 ${timelineZoom.toFixed(1)} 倍`); }
  board.querySelector('.timeline-zoom')?.style.setProperty('--zoom-fill', (controlFromZoom(timelineZoom) / 10) + '%');
  const zoomValue = board.querySelector('.timeline-zoom-value');
  if (zoomValue) zoomValue.textContent = timelineZoom.toFixed(1) + '×';
  const minus = board.querySelector('[data-action="timeline-zoom-out"]');
  const plus = board.querySelector('[data-action="timeline-zoom-in"]');
  if (minus) minus.disabled = timelineZoom <= 1;
  if (plus) plus.disabled = timelineZoom >= 16;
  viewport.scrollLeft = timelineZoom === 1 ? 0 : Math.max(0,center * width - viewport.clientWidth / 2);
  fitFolioEdges(viewport);
  updateTimelineOverflow();
}

function updateTimelineOverflow() {
  const viewport = $('#timelineViewport');
  if (!viewport) return;
  const canScroll = viewport.scrollWidth > viewport.clientWidth + 2;
  $('#timelineScrollActions')?.classList.toggle('hidden',!canScroll);
  viewport.tabIndex = canScroll ? 0 : -1;
}

function revealTimelineToday() {
  const viewport = $('#timelineViewport');
  const todayMarker = $('.dispatch-today');
  if (viewport && todayMarker && viewport.scrollWidth > viewport.clientWidth + 2) {
    viewport.scrollLeft = Math.max(0,todayMarker.offsetLeft - viewport.clientWidth * .42);
  }
}

function centerTimelineRule(id) {
  const viewport = $('#timelineViewport');
  const point = findEventElement('[data-timeline-rule]', 'timelineRule', id);
  if (!viewport || !point || drag) return;
  cancelAnimationFrame(timelineZoomAnimation);
  const view = viewport.getBoundingClientRect();
  const marker = point.getBoundingClientRect();
  const left = viewport.scrollLeft + marker.left + marker.width / 2 - view.left - viewport.clientWidth / 2;
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  viewport.scrollTo({left, behavior:reducedMotion ? 'instant' : 'smooth'});
  highlighted = {type:'rule', id};
  syncTimelineSelection();
}

function scrollTimeline(direction) {
  const viewport = $('#timelineViewport');
  if (viewport) viewport.scrollBy({ left:direction * viewport.clientWidth * .72, behavior:'instant' });
}

window.addEventListener('resize',() => layoutTimeline());
document.addEventListener('input', event => {
  if (event.target.id === 'timelineZoom' && !drag) { cancelAnimationFrame(timelineZoomAnimation); layoutTimeline(zoomFromControl(Number(event.target.value))); }
});

function withWorkspacePosition() {
  const viewport = $('#timelineViewport');
  const offset = viewport?.scrollLeft || 0;
  const scrollTop = $('#workspaceScroll').scrollTop;
  renderWorkspace();
  if ($('#timelineViewport')) $('#timelineViewport').scrollLeft = offset;
  $('#workspaceScroll').scrollTop = scrollTop;
}

function syncTimelineSelection() {
  for (const point of document.querySelectorAll('.sms-point')) {
    const selectedPoint = highlighted?.id === point.dataset.eventId && highlighted.type === point.dataset.eventType;
    point.classList.toggle('is-selected',selectedPoint);
    point.setAttribute('aria-pressed',String(selectedPoint));
  }
  for (const row of document.querySelectorAll('[data-rule-row],[data-history-row]')) {
    const rowId = highlighted?.type === 'rule' ? row.dataset.ruleRow : row.dataset.historyRow;
    row.classList.toggle('is-located', Boolean(highlighted && rowId === highlighted.id));
  }
}

function setAgenda(mode) {
  if (agenda === mode) return true;
  if (dirty) {
    toast('请先保存或取消当前编辑');
    return false;
  }
  if (form?.type === 'rule' || form?.type === 'send') form = null;
  agenda = mode;
  withWorkspacePosition();
  return true;
}

function findEventElement(selector, key, id) {
  return Array.from(document.querySelectorAll(selector)).find(item => item.dataset[key] === id);
}

function locateRule(id, moveFocus = true) {
  if (!setAgenda('planned')) return;
  const contract = current();
  const index = contract?.rules.slice().sort((a,b) => (ruleDate(a,contract) || '').localeCompare(ruleDate(b,contract) || '') || ruleTime(a).localeCompare(ruleTime(b))).findIndex(rule => rule.id === id) ?? -1;
  const page = index < 0 ? 1 : Math.floor(index / agendaPageSize) + 1;
  if (page !== agendaPages.planned) {
    if (dirty || form) { toast('请先保存或取消当前编辑'); return; }
    agendaPages.planned = page;
    withWorkspacePosition();
  }
  highlighted = { type:'rule', id };
  syncTimelineSelection();
  const row = findEventElement('[data-rule-row]','ruleRow',id);
  if (!row) return;
  row.scrollIntoView({ block:'nearest' });
  if (moveFocus) row.focus({ preventScroll:true });
}

let historyDialogState = null;
const historyDialog = $('#smsDialog');

function openHistory(id, trigger) {
  if (dirty) {
    toast('请先保存或取消当前编辑');
    return;
  }
  const contract = current();
  const record = contract?.history?.find(item => item.id === id);
  if (!record) return;
  if (!setAgenda('sent')) return;
  const recordIndex = historyRecords(contract).findIndex(item => item.id === id);
  const page = Math.floor(recordIndex / agendaPageSize) + 1;
  if (page !== agendaPages.sent) { agendaPages.sent = page; withWorkspacePosition(); }
  highlighted = { type:'history', id };
  syncTimelineSelection();
  findEventElement('[data-history-row]','historyRow',id)?.scrollIntoView({ block:'nearest' });
  historyDialogState = { recordId:id, contractId:contract.id, point:trigger.classList.contains('sms-point'), trigger };
  renderHistoryDialog(contract,record);
  historyDialog.showModal();
}


const receiptLabels = { sent:'已发送', failed:'发送失败', unknown:'状态未知' };
const receiptRisks = new Set(['failed']);
function normalizeReceiptStatus(value) {
  if (['sent','pending','delivered'].includes(value)) return 'sent';
  if (['failed','invalid','suspended'].includes(value)) return 'failed';
  return 'unknown';
}
const receiptSources = { manual:'本地登记', simulation:'本地登记', csv:'由 CSV 导入' };

function receiptStatus(record) {
  return normalizeReceiptStatus(record.deliveryStatus);
}

function receiptBadge(record) {
  const status = receiptStatus(record);
  return `<span class="receipt-chip ${status}">${receiptLabels[status]}</span>`;
}

function localReceiptTime(value) {
  const date = new Date(value);
  if (!value || Number.isNaN(date.getTime())) return '';
  return iso(date)+'T'+String(date.getHours()).padStart(2,'0')+':'+String(date.getMinutes()).padStart(2,'0')+':'+String(date.getSeconds()).padStart(2,'0');
}

function receiptFields(record) {
  const status = receiptStatus(record);
  return `<section class="receipt-card" aria-label="发送状态">
    <h3>发送状态 ${receiptBadge(record)}</h3>
    <dl class="receipt-facts">
      <div><dt>消息 ID</dt><dd>${esc(record.id)}</dd></div>
      <div><dt>批次号</dt><dd>${esc(record.batchId || '未记录')}</dd></div>
      ${record.failureReason ? `<div class="wide"><dt>失败或风险原因</dt><dd>${esc(record.failureReason)}</dd></div>` : ''}
      ${record.retryOf ? `<div class="wide"><dt>上一次发送尝试</dt><dd>${esc(record.retryOf)}</dd></div>` : ''}
    </dl>
    ${receiptRisks.has(status) ? `<details id="receiptRetry"><summary>重试发送</summary>
      <form id="receiptRetryForm">
        <div class="receipt-fields"><label class="full">接收手机号<input name="phone" type="tel" required value="${esc(record.phone || '')}"></label><label class="full">短信内容<textarea name="message" rows="2" maxlength="500" required>${esc(record.message || '')}</textarea></label></div>
        <p class="form-hint">${status==='failed' ? '将新增一条发送记录，原失败记录保留。' : '请更换风险号码后重试。原发送记录保留。'}</p>
        <div class="receipt-actions"><button type="submit" class="button small">重新发送</button></div>
      </form>
    </details>` : ''}
  </section>`;
}

function receiptTime(value) {
  const parts = /^([0-9]{4})-([0-9]{2})-([0-9]{2})[T ]([0-9]{2}):([0-9]{2})(?::([0-9]{2})(?:\.[0-9]{1,3})?)?(?:Z|[+-][0-9]{2}:?[0-9]{2})?$/i.exec(value);
  if (!parts) return '';
  const [,year,month,day,hour,minute,second='00'] = parts;
  const [y,m,d,h,min,s] = [year,month,day,hour,minute,second].map(Number);
  const leap = (y%4 === 0 && (y%100 !== 0 || y%400 === 0));
  const monthDays = [31,leap?29:28,31,30,31,30,31,31,30,31,30,31];
  if (!y || m<1 || m>12 || d<1 || d>monthDays[m-1] || h>23 || min>59 || s>59) return '';
  const date = new Date(value.replace(' ','T'));
  return Number.isNaN(date.getTime()) ? '' : date.toISOString();
}

function receiptValues(record, status, deliveredAt, reason, source) {
  if (!['sent','pending','delivered','failed','invalid','suspended','unknown'].includes(status)) throw new Error('请选择发送状态');
  const normalized = normalizeReceiptStatus(status);
  if (reason.length > 300) throw new Error('失败原因最多 300 字');
  const time = deliveredAt ? receiptTime(deliveredAt) : (record.deliveredAt || '');
  if (deliveredAt && !time) throw new Error('时间格式无效');
  if (deliveredAt && Date.parse(time) < Date.parse(record.time)) throw new Error('回执时间不能早于发送时间');
  return { deliveryStatus:normalized, deliveredAt:time, failureReason:normalized === 'failed' ? reason : '', receiptSource:source, receiptUpdatedAt:new Date().toISOString() };
}

function bindReceiptDetails(contract, record) {
  const retry = $('#receiptRetryForm');
  if (retry) retry.onsubmit = event => {
    event.preventDefault();
    if (!receiptRisks.has(receiptStatus(record))) return;
    if ($('#replyForm')?.elements.reply.value.trim()) { toast('请先保存正在登记的回复'); return; }
    const phone = normalizedPhone(retry.elements.phone.value);
    const message = retry.elements.message.value.trim();
    if (!validPhone(phone) || !message) {
      toast(!validPhone(phone) ? '请输入有效的接收号码' : '请输入短信内容');
      return;
    }
    if (receiptStatus(record) !== 'failed' && phone === normalizedPhone(record.phone || '')) {
      toast('请更换风险号码后重试');
      return;
    }
    const previous = contract.history;
    const hasNewerAttempt = previous.some(item=>item.retryOf === record.id);
    if (hasNewerAttempt) {
      toast('这条记录已有新的尝试，请查看最新记录');
      return;
    }
    const attempt = { id:uid(), batchId:'B-'+uid(), time:new Date().toISOString(), phone, message, replies:[], retryOf:record.id, deliveryStatus:'sent' };
    if (record.ruleId && record.plannedDate) Object.assign(attempt,{ruleId:record.ruleId,plannedDate:record.plannedDate});
    contract.history = [attempt,...previous];
    if (!persist()) {
      contract.history = previous;
      return;
    }
    highlighted = {type:'history',id:attempt.id};
    historyDialogState.recordId = attempt.id;
    withWorkspacePosition();
    renderHistoryDialog(contract,attempt);
    historyDialog.querySelector('[data-action="close-history"]').focus();
    toast('已重新发送，原记录已保留');
  };
}

const receiptImportDialog = $('#receiptImportDialog');
let receiptImportRevision = 0;

function csvReceiptRows(text) {
  const rows = [];
  let row = [], cell = '', quoted = false, endedQuote = false;
  const pushCell = () => {row.push(cell); cell=''; endedQuote=false;};
  const pushRow = () => {pushCell(); if (row.some(value=>value.trim())) rows.push(row); row=[];};
  for (let index=0;index<text.length;index++) {
    const char = text[index];
    if (quoted) {
      if (char === '"' && text[index+1] === '"') { cell+='"'; index++; }
      else if (char === '"') { quoted=false; endedQuote=true; }
      else cell+=char;
    } else if (char === ',') pushCell();
    else if (char === '\n' || char === '\r') {
      if (char === '\r' && text[index+1] === '\n') index++;
      pushRow();
    } else if (endedQuote) throw new Error('CSV 引号后须为逗号或换行');
    else if (char === '"') {
      if (cell) throw new Error('CSV 单元格引号书写有误');
      quoted=true;
    } else cell+=char;
  }
  if (quoted) throw new Error('CSV 有未闭合的引号');
  if (cell || row.length || endedQuote) pushRow();
  return rows;
}

const receiptColumns = {
  messageId:['messageid','消息id','短信id'], batchId:['batchid','批次号','批次id'],
  status:['status','deliverystatus','状态','回执状态'], deliveredAt:['deliveredat','送达时间'],
  failureReason:['failurereason','失败原因','风险原因','原因']
};
const receiptStatusAliases = new Map([
  ['已发送','sent'],['已送达','sent'],['成功','sent'],['待回执','sent'],['等待回执','sent'],['状态未知','unknown'],
  ['发送失败','failed'],['失败','failed'],
  ['空号','invalid'],['无效号码','invalid'],['空号或无效号码','invalid'],
  ['停机','suspended'],['停用','suspended'],['停用或停机','suspended']
]);
const receiptReasonAliases = new Set(['空号','无效号码','空号或无效号码','停机','停用','停用或停机']);

function previewReceiptImport(text) {
  const rows = csvReceiptRows(text.replace(/^\uFEFF/,''));
  if (rows.length < 2) throw new Error('CSV 中没有回执数据');
  if (rows.length > 2001) throw new Error('一次最多可导入 2000 条回执');
  const header = rows.shift().map(value=>value.trim().toLowerCase().replace(/[\s_-]/g,''));
  const index = Object.fromEntries(Object.entries(receiptColumns).map(([key,aliases])=>[key,header.findIndex(name=>aliases.includes(name))]));
  if (index.status < 0 || (index.messageId < 0 && index.batchId < 0)) throw new Error('CSV 必须包含 status，以及 messageId 或 batchId');
  const all = data.contracts.flatMap(contract=>contract.history || []);
  const updates = [], errors = [], seen = new Set();
  rows.forEach((row,rowIndex) => {
    const get = name => (row[index[name]] || '').trim();
    const statusText = get('status');
    if (!statusText && !get('deliveredAt') && !get('failureReason')) return;
    try {
      const id = get('messageId'), batch = get('batchId');
      if (!id && !batch) throw new Error('请填写消息 ID 或批次号');
      const matched = all.filter(record=>(!id || record.id === id) && (!batch || record.batchId === batch));
      if (matched.length !== 1) throw new Error(matched.length ? '匹配多条记录，请同时填写消息 ID' : '找不到对应短信，请检查 ID 和批次号');
      const record = matched[0];
      if (seen.has(record)) throw new Error('同一短信在文件中出现多次');
      const aliased = receiptStatusAliases.get(statusText);
      const status = aliased || statusText.toLowerCase();
      const rawReason = get('failureReason') || (receiptReasonAliases.has(statusText) ? statusText : '');
      const values = receiptValues(record,status,get('deliveredAt'),rawReason,'csv');
      seen.add(record);
      updates.push({record,values});
    } catch (error) { errors.push('数据行 '+(rowIndex+1)+'：'+error.message); }
  });
  if (!updates.length && !errors.length) throw new Error('还没有填写任何回执状态');
  return {updates,errors};
}

function downloadReceiptTemplate() {
  const records = current()?.history || [];
  const quoted = value => '"'+String(value || '').replaceAll('"','""')+'"';
  const csv = ['messageId,batchId,status,deliveredAt,failureReason', ...records.map(record=>[quoted(record.id),quoted(record.batchId),'','',''].join(','))].join('\r\n');
  const url = URL.createObjectURL(new Blob(['\uFEFF',csv],{type:'text/csv;charset=utf-8'}));
  const link = document.createElement('a');
  link.href = url;
  link.download = '短信回执模板.csv';
  link.click();
  setTimeout(()=>URL.revokeObjectURL(url),30000);
}

function openReceiptImport() {
  if (dirty) {
    toast('请先保存或取消当前编辑');
    return;
  }
  receiptImportDialog.innerHTML = `<div class="sms-dialog-head">
    <div><h2 id="receiptImportTitle">导入短信回执</h2><p>按消息 ID 或批次号匹配本机发送记录</p></div>
    <button class="icon-button" type="button" data-action="close-receipt-import" aria-label="关闭回执导入">×</button>
  </div><div class="sms-dialog-body">
    <p class="receipt-help">选择 UTF-8 CSV，先校验再应用。状态可填 sent、failed、unknown，或填写中文：已发送、发送失败、状态未知；填「空号」「停机」会记为发送失败并写入原因。没有填写回执内容的模板行将跳过。</p>
    <button class="button secondary small" type="button" data-action="download-receipt-template">下载当前合同模板</button>
    <form id="receiptImportForm">
      <label>回执 CSV<input name="file" type="file" accept=".csv,text/csv" required></label>
      <p class="receipt-preview" id="receiptPreview" aria-live="polite">尚未选择文件。</p>
      <button type="submit" class="button" id="confirmReceiptImport" disabled>应用已校验的回执</button>
    </form>
    <p class="receipt-help">当前仅导入或在本机登记。运营商回执回调尚未接入。</p>
  </div>`;
  const editor = $('#receiptImportForm');
  const preview = $('#receiptPreview');
  const apply = $('#confirmReceiptImport');
  let validated = null, validatedStorage = null;
  editor.elements.file.onchange = async () => {
    const revision = ++receiptImportRevision;
    validated = null;
    apply.disabled = true;
    preview.classList.remove('error');
    const file = editor.elements.file.files[0];
    preview.textContent = file ? '正在校验…' : '尚未选择文件。';
    if (!file) return;
    try {
      if (file.size > 512*1024) throw new Error('回执 CSV 不能超过 512 KB');
      const text = new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer());
      if (revision !== receiptImportRevision || !receiptImportDialog.open) return;
      const {updates,errors} = previewReceiptImport(text);
      if (errors.length) {
        preview.classList.add('error');
        preview.textContent = '发现 '+errors.length+' 条错误，尚未更新任何回执。\n'+errors.slice(0,10).join('\n');
        return;
      }
      validatedStorage = localStorage.getItem(storeKey);
      if (validatedStorage !== JSON.stringify(data)) throw new Error('本机数据已有变动，请刷新页面后重新导入');
      validated = updates;
      apply.disabled = false;
      preview.textContent = '已匹配 '+updates.length+' 条，等待应用。\n'+updates.slice(0,5).map(({record,values})=>record.id+' → '+receiptLabels[values.deliveryStatus]).join('\n');
    } catch (error) {
      if (revision !== receiptImportRevision || !receiptImportDialog.open) return;
      preview.classList.add('error');
      preview.textContent = error instanceof TypeError ? '读取失败，请将文件保存为 UTF-8 CSV 后重试。' : error.message;
    }
  };
  editor.onsubmit = event => {
    event.preventDefault();
    if (!validated?.length) return;
    if (localStorage.getItem(storeKey) !== validatedStorage || JSON.stringify(data) !== validatedStorage) {
      toast('本机数据已有变动，请刷新页面后重新导入');
      return;
    }
    const previous = validated.map(({record,values})=>[record,Object.fromEntries(Object.keys(values).map(key=>[key,record[key]]))]);
    for (const {record,values} of validated) Object.assign(record,values);
    if (!persist()) {
      for (const [record,values] of previous) Object.assign(record,values);
      return;
    }
    const count = validated.length;
    const appliedRecord = validated[0]?.record;
    const appliedContract = appliedRecord ? data.contracts.find(c => (c.history || []).some(h => h === appliedRecord)) : null;
    validated = null;
    receiptImportDialog.close();
    withWorkspacePosition();
    if (appliedContract && appliedRecord && smsDialog.open && historyDialogState?.recordId === appliedRecord.id) {
      renderHistoryDialog(appliedContract, appliedRecord);
    }
    $('#openReceiptImport')?.focus({preventScroll:true});
    toast('已更新 '+count+' 条回执');
  };
  receiptImportDialog.showModal();
}

function renderHistoryDialog(contract, record) {
  const replies = record.replies || [];
  historyDialog.innerHTML = `<div class="sms-dialog-head">
    <div><h2 id="smsDialogTitle">短信详情</h2><p>${esc(contract.name)} · ${esc(detailsTime(record.time))}</p>${record.automaticSimulation ? `<p>计划日期 ${esc(record.plannedDate)}</p>` : ''}</div>
    <button class="icon-button" type="button" data-action="close-history" aria-label="关闭短信详情" autofocus>×</button>
  </div>
  <div class="sms-dialog-body">
    <h3>发送内容 · ${esc(record.phone || '号码未记录')}</h3>
    <p class="sms-message-body">${esc(record.message)}</p>
    ${receiptFields(record)}
    <h3>回复 ${replies.length ? '· '+replies.length+' 条' : ''}</h3>
    ${replies.length ? replies.map(reply => `<p class="sms-reply"><time>${esc(detailsTime(reply.time))}</time>${esc(reply.message)}</p>`).join('') : '<p class="sms-no-reply">暂无回复</p>'}
    <form id="replyForm"><label>登记回复<textarea name="reply" rows="2" maxlength="500" required placeholder="录入收到的回复内容"></textarea></label><div class="form-actions"><p class="form-hint">回复仅保存在本机。</p><button class="button" type="submit">保存回复</button></div></form>
  </div>`;
  bindReceiptDetails(contract,record);
  $('#replyForm').onsubmit = event => {
    event.preventDefault();
    const field = event.currentTarget.elements.reply;
    const message = field.value.trim();
    if (!message) return;
    const previous = record.replies;
    record.replies = [...(previous || []), {id:uid(),time:new Date().toISOString(),message}];
    if (!persist()) { record.replies = previous; return; }
    withWorkspacePosition();
    renderHistoryDialog(contract,record);
    $('#replyForm').elements.reply.focus();
  };
}

historyDialog.addEventListener('close',() => {
  const state = historyDialogState;
  historyDialogState = null;
  if (!state || state.contractId !== selected) return;
  const target = (state.trigger.isConnected ? state.trigger : null) ||
    findEventElement(state.point ? '.sms-point.past' : '[data-history-row]',state.point ? 'openHistory' : 'historyRow',state.recordId) ||
    findEventElement('[data-history-row]','historyRow',state.recordId);
  const bounds = target?.getBoundingClientRect();
  const visible = $('#workspaceScroll').getBoundingClientRect();
  const returnTarget = bounds && bounds.top >= visible.top && bounds.bottom <= visible.bottom
    ? target : findEventElement('[data-history-row]','historyRow',state.recordId);
  returnTarget?.focus({ preventScroll:true });
});

function movedRule(rule, contract, date) {
  if (rule.kind === 'custom') return { ...rule, date };
  const isStart = rule.kind.endsWith('Start');
  const difference = diff(date,isStart ? contract.start : contract.end);
  if (Math.abs(difference) > 9999) return null;
  const direction = difference === 0 ? (rule.kind.startsWith('before') ? 'before' : 'after') : difference < 0 ? 'before' : 'after';
  return { ...rule, days:Math.abs(difference), kind:direction + (isStart ? 'Start' : 'End') };
}

function changeRuleDate(id, date) {
  const contract = current();
  const rule = contract?.rules.find(item => item.id === id);
  if (!rule || ruleSendRecord(contract,rule) || date < today()) return false;
  if ((contract.history || []).some(record => record.ruleId === id && record.plannedDate === date)) {
    toast('这条安排在该日期已有发送记录');
    return false;
  }
  const replacement = movedRule(rule,contract,date);
  if (!replacement) {
    toast('超出此相对提醒的日期范围');
    return false;
  }
  const previous = contract.rules;
  contract.rules = previous.map(item => item.id === id ? replacement : item);
  if (!persist()) {
    contract.rules = previous;
    return false;
  }
  form = null;
  agenda = 'planned';
  agendaPages.planned = Math.floor(contract.rules.slice().sort((a,b) => (ruleDate(a,contract) || '').localeCompare(ruleDate(b,contract) || '') || ruleTime(a).localeCompare(ruleTime(b))).findIndex(item => item.id === id) / agendaPageSize) + 1;
  highlighted = { type:'rule',id };
  withWorkspacePosition();
  toast('提醒日期已更新为 '+date);
  return true;
}

function dragToDate(event) {
  const plot = $('#timelinePlot');
  const viewport = $('#timelineViewport');
  if (!plot || !viewport) return;
  const visible = viewport.getBoundingClientRect();
  if (event.clientX > visible.right - 21) viewport.scrollLeft += 18;
  if (event.clientX < visible.left + 21) viewport.scrollLeft -= 18;
  const bounds = plot.getBoundingClientRect();
  const minDay = diff(today(),plot.dataset.lower);
  const range = Number(plot.dataset.range);
  const day = Math.min(range,Math.max(minDay,Math.round((event.clientX-bounds.left-timelineInset)/Math.max(1,bounds.width - 2 * timelineInset)*range)));
  drag.date = shift(plot.dataset.lower,day);
  drag.point.style.setProperty('--x',`calc(${day/range*100}% + ${timelineInset - 2 * timelineInset * day / range}px)`);
  const preview = $('#dragPreview');
  preview.textContent = '改为 '+drag.date;
  preview.classList.remove('hidden');
}

document.addEventListener('pointerdown',event => {
  const point = event.target.closest('.sms-point.future');
  if (!point || event.button !== 0 || drag || historyDialog.open || saving) return;
  suppressTimelineClick = null;
  drag = {
    point, id:point.dataset.timelineRule, pointerId:event.pointerId, x:event.clientX, moved:false,
    oldPosition:point.style.getPropertyValue('--x'), date:null
  };
  point.setPointerCapture(event.pointerId);
});

document.addEventListener('pointermove',event => {
  if (!drag || drag.pointerId !== event.pointerId) return;
  if (!drag.moved && Math.abs(event.clientX - drag.x) < 5) return;
  if (dirty) {
    suppressTimelineClick = drag.id;
    resetTimelineDrag();
    toast('请先保存或取消当前编辑');
    return;
  }
  drag.moved = true;
  drag.point.classList.add('is-dragging');
  dragToDate(event);
});

function resetTimelineDrag() {
  if (!drag) return;
  drag.point.style.setProperty('--x',drag.oldPosition);
  drag.point.classList.remove('is-dragging');
  $('#dragPreview')?.classList.add('hidden');
  const { point, pointerId } = drag;
  drag = null;
  if (point.hasPointerCapture(pointerId)) point.releasePointerCapture(pointerId);
}

document.addEventListener('pointerup',event => {
  if (!drag || drag.pointerId !== event.pointerId) return;
  const { id, date, moved } = drag;
  resetTimelineDrag();
  if (!moved) return;
  suppressTimelineClick = id;
  const contract = current();
  const rule = contract?.rules.find(item => item.id === id);
  if (rule && date && date !== ruleDate(rule,contract) && changeRuleDate(id,date)) {
    findEventElement('.sms-point.future','timelineRule',id)?.focus({ preventScroll:true });
  } else {
    locateRule(id,false);
  }
});

document.addEventListener('pointercancel',event => {
  if (drag?.pointerId === event.pointerId) resetTimelineDrag();
});

document.addEventListener('lostpointercapture',event => {
  if (drag?.pointerId === event.pointerId) resetTimelineDrag();
});

document.addEventListener('keydown',event => {
  const point = event.target.closest?.('.sms-point.future');
  if (!point || event.altKey || event.ctrlKey || event.metaKey || !['ArrowLeft','ArrowRight'].includes(event.key) || historyDialog.open) return;
  event.preventDefault();
  suppressTimelineClick = null;
  if (dirty) {
    toast('请先保存或取消当前编辑');
    return;
  }
  const contract = current();
  const rule = contract.rules.find(item => item.id === point.dataset.timelineRule);
  if (!rule) return;
  const date = shift(ruleDate(rule,contract),event.key === 'ArrowLeft' ? -1 : 1);
  if (date < today()) {
    toast('提醒日期不能早于今天');
    return;
  }
  if (changeRuleDate(rule.id,date)) findEventElement('.sms-point.future','timelineRule',rule.id)?.focus({ preventScroll:true });
});


const DASHBOARD_STATUSES = [
  { id:'sent', label:'已发送' }, { id:'failed', label:'发送失败', risk:true },
  { id:'unknown', label:'状态未知' }
];
const DASHBOARD_CONTRACTS = [
  { id:'pending',label:'未开始' }, { id:'active',label:'进行中' },
  { id:'soon',label:'临期' }, { id:'overdue',label:'已超时',risk:true },
  { id:'archived',label:'已归档' }
];
const dashboardDialog = $('#contractDashboard');
const dashboardTrigger = $('#openContractDashboard');
let dashboardLimit = 12;
let dashboardRecords = [];
let dashboardFollowups = new Set();
let dashboardLeaveForContract = false;

function dashboardStatusFor(record) {
  return DASHBOARD_STATUSES.find(option => option.id === receiptStatus(record)) || DASHBOARD_STATUSES.at(-1);
}

function dashboardDistribution(options, totals, total) {
  return `<dl class="dashboard-distribution">${options.map(option => {
    const value = totals[option.id] || 0;
    return `<div><dt>${option.label}</dt><span class="dashboard-meter${option.risk ? ' risk' : ''}" aria-hidden="true" style="--fill:${total ? value / total * 100 : 0}%"><i></i></span><dd>${value}</dd></div>`;
  }).join('')}</dl>`;
}

function dashboardKpi(label,value) {
  return `<div class="dashboard-kpi"><span>${esc(label)}</span><strong>${esc(value)}</strong></div>`;
}

function dashboardRetryChain(record, byId) {
  const visited = new Set([record.id]);
  let chainId = record.id;
  let parentId = record.retryOf;
  while (parentId && !visited.has(parentId)) {
    visited.add(parentId);
    chainId = parentId;
    parentId = byId.get(parentId)?.retryOf;
  }
  return chainId;
}

function dashboardRecordTime(record) {
  const parsed = record.time ? Date.parse(record.time) : NaN;
  return Number.isFinite(parsed) ? parsed : -Infinity;
}

function renderContractDashboard() {
  const scope = $('#dashboardScope').value;
  const period = $('#dashboardPeriod').value;
  const contracts = data.contracts.filter(contract => scope === 'all' || (scope === 'archived') === Boolean(contract.archived));
  const contractCounts = {};
  const deliveryCounts = {};
  const now = today();
  const cutoff = period === 'all' ? null : shift(now,1 - Number(period));
  dashboardRecords = [];
  dashboardFollowups = new Set();
  const knownDeliveries = new Map();
  for (const contract of contracts) {
    const kind = contract.archived ? 'archived' : status(contract).kind;
    contractCounts[kind] = (contractCounts[kind] || 0) + 1;
    const history = contract.history || [];
    const byId = new Map(history.map(record => [record.id,record]));
    for (const record of history) {
      const time = dashboardRecordTime(record);
      const day = time === -Infinity ? '' : iso(new Date(time));
      const delivery = dashboardStatusFor(record);
      const chain = JSON.stringify([contract.id,dashboardRetryChain(record,byId)]);
      if (delivery.id === 'sent') {
        knownDeliveries.set(chain,Math.max(time,knownDeliveries.get(chain) ?? -Infinity));
      }
      if (cutoff && (!day || day < cutoff || day > now)) continue;
      deliveryCounts[delivery.id] = (deliveryCounts[delivery.id] || 0) + 1;
      dashboardRecords.push({ contract, record, delivery, time, chain });
    }
  }
  dashboardRecords.sort((first,second) => first.time === second.time ? 0 : second.time - first.time);
  const countedChains = new Set();
  for (const item of dashboardRecords) {
    const deliveredTime = knownDeliveries.get(item.chain);
    if (!item.delivery.risk || countedChains.has(item.chain) || (deliveredTime != null && deliveredTime >= item.time)) continue;
    countedChains.add(item.chain);
    dashboardFollowups.add(item);
  }
  const attempts = dashboardRecords.length;
  const batches = new Set(dashboardRecords.map(item => item.record.batchId).filter(Boolean)).size;
  const failures = deliveryCounts.failed || 0;

  $('#dashboardOverview').innerHTML = `<div class="dashboard-panels">
    <section class="dashboard-panel" aria-label="合同状态"><h3>合同状态</h3>
      <div class="dashboard-kpis">${dashboardKpi('共计合同',contracts.length)}${dashboardKpi('临期或超时',(contractCounts.soon || 0) + (contractCounts.overdue || 0))}</div>
      ${dashboardDistribution(DASHBOARD_CONTRACTS,contractCounts,contracts.length)}
      <p class="dashboard-footnote">按当前日期计算，已归档单独计数。</p>
    </section>
    <section class="dashboard-panel" aria-label="短信发送"><h3>短信发送</h3>
      <div class="dashboard-kpis">${dashboardKpi('发送尝试',attempts)}${dashboardKpi('批次',batches)}${dashboardKpi('失败尝试',failures)}${dashboardKpi('需跟进',dashboardFollowups.size)}</div>
      ${dashboardDistribution(DASHBOARD_STATUSES,deliveryCounts,attempts)}
      <p class="dashboard-footnote">需跟进按重试链去重。</p>
    </section>
  </div>`;
  renderDashboardRecords();
}

function renderDashboardRecords() {
  const filter = $('#dashboardDeliveryFilter')?.value || 'all';
  const filtered = dashboardRecords.filter(item => filter === 'all' || (filter === 'attention' ? dashboardFollowups.has(item) : item.delivery.id === filter));
  const html = filtered.slice(0,dashboardLimit).map(({ contract,record,delivery }) => {
    const timestamp = detailsTime(record.time);
    const result = '';
    const group = record.batchId || '无批次号';
    return `<button type="button" class="dashboard-record" data-dashboard-contract="${esc(contract.id)}" data-dashboard-message="${esc(record.id)}" title="打开短信详情">
      <span class="dashboard-contract"><strong>${esc(contract.name)}</strong><small>${esc(record.phone || '号码未记录')} · ${esc(group)}</small></span>
      <time title="${esc(timestamp+result)}">${esc(timestamp)}</time>
      <span class="dashboard-record-status${delivery.risk ? ' risk' : ''}">${delivery.label}</span><span aria-hidden="true">›</span>
    </button>`;
  }).join('');
  const count = filtered.length;
  $('#dashboardDetails').innerHTML = count
    ? `<p class="dashboard-count-line">显示 ${Math.min(count,dashboardLimit)} / ${count} 条 · 点击查看短信详情</p><div class="dashboard-records">${html}</div>${count > dashboardLimit ? '<button type="button" class="button secondary small dashboard-more" id="dashboardMore">查看更多</button>' : ''}`
    : '<p class="dashboard-empty">当前筛选范围没有短信记录。</p>';
}

dashboardTrigger.addEventListener('click',() => {
  if (dashboardDialog.open) return;
  dashboardLeaveForContract = false;
  dashboardLimit = 12;
  renderContractDashboard();
  dashboardDialog.showModal();
});

dashboardDialog.addEventListener('change',event => {
  if (!['dashboardScope','dashboardPeriod','dashboardDeliveryFilter'].includes(event.target.id)) return;
  dashboardLimit = 12;
  if (event.target.id === 'dashboardDeliveryFilter') renderDashboardRecords();
  else renderContractDashboard();
});

dashboardDialog.addEventListener('click',event => {
  if (event.target.closest('#dashboardMore')) {
    dashboardLimit += 12;
    renderDashboardRecords();
    return;
  }
  const row = event.target.closest('[data-dashboard-contract]');
  if (!row) return;
  if (dirty || saving) {
    toast('请先关闭看板并保存或取消当前编辑');
    return;
  }
  const contract = data.contracts.find(item => item.id === row.dataset.dashboardContract);
  const recordId = row.dataset.dashboardMessage;
  if (!contract) return;
  dashboardLeaveForContract = true;
  dashboardDialog.close();
  setLibraryView(contract.archived ? 'archived' : 'active');
  filter = 'all';
  query = '';
  $('#search').value = '';
  openContract(contract.id);
  openHistory(recordId,dashboardTrigger);
});

dashboardDialog.addEventListener('close',() => {
  if (!dashboardLeaveForContract) dashboardTrigger.focus({preventScroll:true});
  dashboardLeaveForContract = false;
});

function renderList() {
  const search = query.trim().toLowerCase();
  const contracts = data.contracts.filter(contract => Boolean(contract.archived) === (libraryView === 'archived'));
  $('#libraryHeading').textContent = libraryView === 'archived' ? '已归档合同' : '我的合同';
  $('#activeCount').textContent = data.contracts.filter(contract => !contract.archived).length;
  $('#archivedCount').textContent = data.contracts.filter(contract => contract.archived).length;
  document.querySelectorAll('[data-library-view]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.libraryView === libraryView)));
  const visible = contracts.filter(contract => {
    const matches = [contract.name, contract.institution, contract.number, contract.contact?.name]
      .some(value => (value || '').toLowerCase().includes(search));
    return matches && (filter === 'all' || status(contract).kind === filter || (filter === 'active' && status(contract).kind === 'soon'));
  });
  $('#total').textContent = search || filter !== 'all'
    ? `${visible.length} / ${contracts.length} 份`
    : `共 ${contracts.length} 份`;
  $('#contractList').innerHTML = visible.length ? visible.map(contract => {
    const state = status(contract);
    const active = selected === contract.id;
    const due = `${state.label} ${state.days} 天`;
    return `<div class="contract-entry"><button type="button" class="contract-item ${active ? 'selected' : ''}" data-open="${esc(contract.id)}" title="打开合同" aria-pressed="${active}">
      <span class="item-head"><strong>${esc(contract.name)}</strong></span>
      <span class="item-meta"><span class="item-org">${esc(contract.institution || '')}</span><span class="item-status ${state.kind}">${state.name}</span></span>
      <span class="item-bottom"><span>${esc(contract.number || contract.end)}</span><b class="${state.kind}">${due}</b></span>
    </button><div class="contract-actions">
      <button type="button" class="contract-action" data-contract-archive="${esc(contract.id)}" data-tooltip="${contract.archived ? '恢复合同' : '归档合同'}" aria-label="${contract.archived ? '恢复' : '归档'}${esc(contract.name)}"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="5" rx="1"/><path d="M5 9v10a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9M10 13h4"/></svg></button>
      <button type="button" class="contract-action delete" data-contract-delete="${esc(contract.id)}" data-tooltip="删除合同" aria-label="删除${esc(contract.name)}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5"/></svg></button>
    </div></div>`;
  }).join('') : libraryView === 'archived' && !search && filter === 'all' ? '<div class="list-empty">还没有归档的合同。</div>' : '<div class="list-empty">当前没有可显示的合同。</div>';
  document.querySelectorAll('[data-filter]').forEach(button => {
    const active = button.dataset.filter === filter;
    button.classList.toggle('active', active);
    button.setAttribute('aria-pressed', String(active));
  });
}


function contractForm(contract) {
  const contact = contract?.contact;
  const usesDefault = contract?.rules.some(rule => rule.recipient === 'default');
  return `<form id="contractForm" class="contract-editor">
    <header class="editor-header"><h2>${contract ? '编辑合同档案' : '新建合同'}</h2>
      <p>标有 * 的项目必填，其余资料可稍后补齐。</p>
    </header>
    <fieldset><legend>合同信息</legend><div class="form-grid">
      <label>合同名称 *<input name="name" required maxlength="60" value="${esc(contract?.name)}" placeholder="输入合同名称"></label>
      <label>对方机构名称${!contract || contract.institution ? ' *' : ''}<input name="institution" ${contract?.institution ? 'required' : contract ? '' : 'required'} maxlength="100" value="${esc(contract?.institution)}" placeholder="输入对方机构全称"></label>
      <label>合同编号<input name="number" maxlength="60" value="${esc(contract?.number)}" placeholder="例如：AF-010"></label>
      <label>合同类型<select name="category">
        <option value="">选择合同类型</option>
        ${['服务','采购','销售','租赁','合作','其他'].map(value => `<option ${value === contract?.category ? 'selected' : ''}>${value}</option>`).join('')}
      </select></label>
      <label>我方签约主体<input name="ourParty" maxlength="100" value="${esc(contract?.ourParty)}" placeholder="输入我方机构全称"></label>
      <label>经办部门<input name="department" maxlength="60" value="${esc(contract?.department)}" placeholder="例如：设计组"></label>
    </div></fieldset>
    <fieldset><legend>履约与付款</legend><div class="form-grid">
      <label>开始日期 *<input name="start" type="date" required value="${esc(contract?.start)}"></label>
      <label>结束日期 *<input name="end" type="date" required value="${esc(contract?.end)}"></label>
      <label>签约日期<input name="signedDate" type="date" value="${esc(contract?.signedDate)}"></label>
      <label>合同金额（人民币元）<input name="amount" type="number" min="0" step="0.01" inputmode="decimal" value="${esc(contract?.amount)}" placeholder="0.00"></label>
      <label class="full">付款约定<textarea name="paymentTerms" rows="2" maxlength="500" placeholder="例如：核对交付清单后结清余款">${esc(contract?.paymentTerms)}</textarea></label>
      <label class="full">业务摘要<textarea name="description" rows="2" maxlength="1000" placeholder="记录合同范围、交付内容或关键事项">${esc(contract?.description)}</textarea></label>
    </div></fieldset>
    <fieldset><legend>负责人及短信联系</legend><div class="form-grid">
      <label>负责人姓名<input name="contactName" maxlength="40" value="${esc(contact?.name)}" placeholder="输入姓名"></label>
      <label>岗位或部门<input name="contactRole" maxlength="60" value="${esc(contact?.role)}" placeholder="例如：项目协调员"></label>
      <label>默认短信手机号<input name="contactPhone" type="tel" maxlength="30" value="${esc(contact?.phone)}" placeholder="填写演示号码"></label>
    </div><p class="form-hint">${usesDefault ? '修改默认号码会同步到使用默认号码的提醒。' : '添加短信提醒或模拟发送时，可以选用这个号码。'}</p></fieldset>
    <fieldset><legend>附件</legend><div class="form-grid">
      <label>合同文件（PDF）<span class="form-hint">${contract?.files?.pdf ? '当前：'+esc(contract.files.pdf.name) : '尚未上传'}</span><input name="pdfAttachment" type="file" accept=".pdf,application/pdf"></label>
      <label>用户手册（Word）<span class="form-hint">${contract?.files?.word ? '当前：'+esc(contract.files.word.name) : '尚未上传'}</span><input name="wordAttachment" type="file" accept=".doc,.docx,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"></label>
    </div><p class="form-hint">${contract ? '选择新文件后点击保存即可替换；不选择则保留现有文件。' : '文件可稍后补充。'}</p></fieldset>
    <div class="form-actions editor-actions"><button class="button" type="submit">保存合同</button><button class="button secondary" type="button" data-action="cancel-form">取消</button></div>
  </form>`;
}

function contractFacts(contract) {
  const amount = contract.amount === '' || contract.amount == null
    ? '' : new Intl.NumberFormat('zh-CN', { style:'currency', currency:'CNY' }).format(Number(contract.amount));
  const facts = [
    ['合同编号', contract.number], ['合同类型', contract.category], ['我方签约主体', contract.ourParty],
    ['经办部门', contract.department], ['签约日期', contract.signedDate], ['合同金额', amount]
  ];
  return `<details class="archive-details" open><summary class="facts-summary">合同档案</summary>
    <dl class="fact-grid">${facts.map(([key,value]) => `<div><dt>${key}</dt><dd>${esc(value || '未填写')}</dd></div>`).join('')}
    <div class="fact-wide"><dt>付款约定</dt><dd>${esc(contract.paymentTerms || '未填写')}</dd></div>
    <div class="fact-wide"><dt>业务摘要</dt><dd>${esc(contract.description || '未填写')}</dd></div></dl>
    ${form?.type === 'contractEdit' ? '' : '<button type="button" class="text-button" data-action="edit-contract">编辑合同档案</button>'}
  </details>`;
}

function effectivePhone(rule, contract) {
  return rule.recipient === 'default' ? contract.contact?.phone || '' : rule.phone || '';
}

function ruleForm(rule, contract, immediate = false) {
  const kind = rule?.kind || 'beforeEnd';
  const contact = contract.contact;
  const hasDefault = Boolean(contact?.phone);
  const useDefault = rule ? rule.recipient === 'default' : hasDefault;
  return `<form id="ruleForm" class="form-panel">
    <div class="form-title"><h2>${immediate ? "模拟发送" : rule ? "编辑短信提醒" : "添加短信提醒"}</h2></div>
    <div class="form-grid">
      ${immediate ? "" : `<label>发送时间<select name="kind" id="ruleKind">${Object.entries(kinds).map(([value, label]) => `<option value="${value}" ${kind === value ? 'selected' : ''}>${value === 'custom' ? label : '合同' + label}</option>`).join('')}</select></label>
      <label id="daysField" class="${kind === 'custom' ? 'hidden' : ''}">相差天数<input name="days" type="number" min="0" max="9999" value="${esc(rule?.days ?? 7)}" ${kind !== 'custom' ? 'required' : ''}></label>
      <label id="dateField" class="${kind === 'custom' ? '' : 'hidden'}">指定日期<input name="date" type="date" value="${esc(rule?.date)}" ${kind === 'custom' ? 'required' : ''}></label>
      <label>发送时刻<input name="sendTime" type="time" value="${esc(ruleTime(rule || {}))}" required></label>`}
      <label>接收号码<select name="recipient" id="recipientMode">
        <option value="default" ${useDefault ? 'selected' : ''} ${!hasDefault && !useDefault ? 'disabled' : ''}>${hasDefault ? '使用默认号码' : '默认号码未设置'}</option>
        <option value="custom" ${!useDefault ? 'selected' : ''}>自填号码</option>
      </select></label>
      <div id="defaultPhoneField" class="recipient-readout ${useDefault ? '' : 'hidden'}">${hasDefault ? esc([contact.name, contact.phone].filter(Boolean).join(' · ')) : '请在合同里设置默认号码'} </div>
      <label id="customPhoneField" class="${useDefault ? 'hidden' : ''}">短信接收手机号<input name="phone" type="tel" ${useDefault ? '' : 'required'} maxlength="30" value="${esc(rule?.recipient === 'default' ? '' : rule?.phone)}" placeholder="填写演示号码"></label>
      ${immediate ? "" : `<label class="reminder-status-field"><span class="status-label">提醒状态</span><select name="enabled"><option value="true" ${rule?.enabled !== false ? 'selected' : ''}>已启用</option><option value="false" ${rule?.enabled === false ? 'selected' : ''}>已暂停</option></select></label>`}
      <label class="full">短信内容<textarea name="message" required maxlength="500" placeholder="输入短信内容">${esc(rule?.message)}</textarea></label>
    </div>
    <div class="form-actions"><button class="button" type="submit">${immediate ? "模拟发送短信" : "保存提醒"}</button><button class="button secondary" type="button" data-action="cancel-form">取消</button></div>
  </form>`;
}

function contactPanel(contract) {
  const contact = contract.contact;
  return `<aside class="contact-panel">
    <div class="contact-heading"><h2>负责人</h2><button class="text-button" data-action="edit-contact">${contact?.name || contact?.phone ? '编辑' : '设置'}</button></div>
    <div><p class="contact-name">${esc(contact?.name || '尚未登记')}</p>
    ${contact?.role ? `<p class="contact-role">${esc(contact.role)}</p>` : ''}</div>
    <dl class="contact-phone"><dt>默认短信号</dt><dd>${esc(contact?.phone || '未设置')}</dd></dl>
  </aside>`;
}

function empty() {
  const count = data.contracts.length;
  return `<div class="empty-inner">
    <div class="empty-glyph" aria-hidden="true"><span></span><span></span><span></span></div>
    <h2>${count ? '选择一份合同' : '开始建立合同档案'}</h2>
    <p>${count ? '从左侧打开合同，查看履约进度和短信安排。' : '录入合同、添加附件，再设定需要跟进的日期。'}</p>
    <div class="empty-actions">
      <button class="button" type="button" data-action="start-contract">＋ 新建合同</button>
      ${count
        ? '<button class="button secondary" type="button" data-action="focus-search">搜索合同</button>'
        : ''}
    </div>
  </div>`;
}


function historyRecords(contract) {
  return (contract.history || []).slice().sort((first, second) => Date.parse(second.time) - Date.parse(first.time));
}

function ruleSendRecord(contract, rule) {
  const date = ruleDate(rule, contract);
  return (contract.history || []).find(record => record.ruleId === rule.id && record.plannedDate === date);
}

function ruleTime(rule) {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(rule.time || '') ? rule.time : '09:00';
}
function reminderDue(rule, contract, now = new Date()) {
  const date = ruleDate(rule,contract);
  if (!date) return false;
  const scheduled = new Date(date + 'T' + ruleTime(rule) + ':00');
  return !Number.isNaN(scheduled.getTime()) && scheduled <= now;
}
function nextReminder(contract, now) {
  return contract.rules
    .map(rule => ({ rule, date:ruleDate(rule, contract) }))
    .filter(item => item.rule.enabled && effectivePhone(item.rule, contract) && item.date >= now && !ruleSendRecord(contract,item.rule))
    .sort((first, second) => first.date.localeCompare(second.date) || ruleTime(first.rule).localeCompare(ruleTime(second.rule)))[0];
}

function timelineEvents(contract, now) {
  const sent = historyRecords(contract).map(record => ({ id:record.id, date:storedDate(record), record })).filter(item => item.date);
  const upcoming = contract.rules.map(rule => ({ id:rule.id, date:ruleDate(rule,contract), rule }))
    .filter(item => item.date >= now && !ruleSendRecord(contract,item.rule));
  return { sent, upcoming };
}

function eventTracks(events, lower, range, width) {
  const tracks = [];
  const positioned = events.slice().sort((first, second) => first.date.localeCompare(second.date)).map(item => {
    const day = diff(item.date, lower);
    const x = day / range * width;
    let lane = tracks.findIndex(lastX => x - lastX >= timelinePointDistance);
    if (lane === -1) lane = tracks.length;
    tracks[lane] = x;
    return { ...item, x:day / range * 100, lane };
  });
  return { events:positioned, height:Math.max(1, tracks.length) * timelineLaneGap + 6 };
}

function compactDate(date) {
  return date.slice(5).replace('-', '/');
}

function timeline(contract, state, next, now) {
  if (timelineZoomContract !== contract.id) { timelineZoomContract = contract.id; timelineZoom = 1; }
  const items = timelineEvents(contract,now);
  const milestones = new Map();
  function addMilestone(date, kind, label) {
    if (!date) return;
    if (!milestones.has(date)) milestones.set(date, []);
    milestones.get(date).push({kind, label});
  }
  addMilestone(now, 'today', '今日');
  if (state.kind !== 'pending') {
    addMilestone(contract.start, 'start', '开始');
    addMilestone(contract.end, state.kind === 'overdue' ? 'overdue' : 'end', state.kind === 'overdue' ? '超时' : '结束');
  }
  const dates = [...milestones.keys(), ...items.sent.map(item => item.date), ...items.upcoming.map(item => item.date)].sort();
  const earliest = dates.length && dates[0] < now ? dates[0] : now;
  const latest = dates.at(-1) > shift(now,30) ? dates.at(-1) : shift(now,30);
  const lower = shift(earliest,-3);
  const range = diff(shift(latest,8),lower);
  const width = 0;
  const events = eventTracks([...items.sent.map(item => ({...item,type:'history'})), ...items.upcoming.map(item => ({...item,type:'rule'}))],lower,range,width);
  const selectedClass = (type,id) => highlighted?.type === type && highlighted.id === id ? ' is-selected' : '';
  const milestoneMarkup = [...milestones].sort(([left],[right]) => left.localeCompare(right)).map(([date, labels]) => {
    const classes = ['dispatch-milestone'];
    if (labels.some(item => item.kind === 'today')) classes.push('dispatch-today');
    if (labels.some(item => item.kind !== 'today')) classes.push('is-boundary');
    if (labels.some(item => item.kind === 'overdue')) classes.push('is-overdue');
    const abbreviations = {start:'开始', end:'结束', overdue:'逾期', today:'今天'};
    const caption = labels.map(({kind, label}) => `<time class="dispatch-milestone-label is-${kind}" datetime="${esc(date)}" title="${label} ${esc(date)}" aria-label="${label} ${esc(date)}"><span class="milestone-key">${abbreviations[kind]}</span><span class="milestone-dot" aria-hidden="true">·</span><span>${compactDate(date)}</span></time>`).join('');
    return `<div class="${classes.join(' ')}" data-date="${esc(date)}" style="--x:${diff(date,lower)/range*100}%">${caption}</div>`;
  }).join('');
  const markers = events.events.map(item => {
    const type = item.type;
    const planned = type === 'rule';
    const active = highlighted?.type === type && highlighted.id === item.id;
    const isNext = planned && next?.rule.id === item.id;
    const caption = planned ? (isNext ? '下一条提醒' : item.rule.enabled ? '已安排' : '暂停的安排') : (item.record.replies?.length ? '已发送，有回复' : '已发送');
    const position = item.lane * timelineLaneGap + timelineFirstPoint;
    const description = `${item.date}${planned ? ' '+ruleTime(item.rule) : ''} · ${caption} · ${item.rule?.message || item.record?.message || ''}`;
    const attribute = planned ? 'data-timeline-rule' : 'data-open-history';
    return `<button type="button" class="sms-point ${planned ? 'future' : 'past'}${planned && !item.rule.enabled ? ' paused' : ''}${!planned && item.record.replies?.length ? ' replied' : ''}${isNext ? ' is-next' : ''}${selectedClass(type,item.id)}"
      ${attribute}="${esc(item.id)}" data-event-type="${type}" data-event-id="${esc(item.id)}" data-date="${esc(item.date)}"
      aria-label="${esc(description)}" aria-pressed="${active}" ${planned ? 'aria-keyshortcuts="ArrowLeft ArrowRight"' : ''} title="${esc(description)}${planned ? ' · 拖动或用左右方向键改期' : ''}" style="--x:${item.x}%;--y:calc(var(--track-ticks) + ${position}px)"><span class="sms-diamond" aria-hidden="true"></span></button>`;
  }).join('');

  return `<section class="dispatch-board" aria-label="短信时间轴" style="--events-height:${events.height}px;--plot-width:${width}px;--timeline-inset:${timelineInset}px">
    <header class="dispatch-head"><div class="dispatch-heading"><h2>短信时间轴</h2><p class="dispatch-term">合同履约期 <time>${esc(contract.start)}</time> — <time>${esc(contract.end)}</time></p></div>
      <div class="timeline-zoom" role="group" aria-label="时间轴缩放"><button type="button" class="icon-button" data-action="timeline-zoom-out" aria-label="缩小时间轴">−</button><span class="timeline-zoom-track"><span class="timeline-zoom-ruler"><input type="range" id="timelineZoom" min="0" max="1000" step="1" value="${Math.round(Math.sqrt((timelineZoom-1)/15)*1000)}" aria-label="时间轴缩放"></span><output class="timeline-zoom-value" aria-hidden="true">${timelineZoom.toFixed(1)}×</output></span><button type="button" class="icon-button" data-action="timeline-zoom-in" aria-label="放大时间轴">＋</button><button type="button" class="timeline-fit" data-action="timeline-fit">全览</button></div>
      <div class="dispatch-summary">
        <div class="dispatch-count ${state.kind}"><span class="dispatch-state">${state.name}</span><span>${state.kind === 'overdue' ? '已过' : state.label}</span><strong>${state.days}</strong><span>天</span></div>
        ${next ? `<div class="dispatch-next"><span>下次提醒</span><button type="button" class="dispatch-center" data-action="timeline-center-next" data-id="${esc(next.rule.id)}" title="定位到时间轴节点" aria-label="定位下一条提醒 ${esc(next.date)} ${ruleTime(next.rule)}"><time datetime="${esc(next.date)}T${ruleTime(next.rule)}">${compactDate(next.date)} · ${ruleTime(next.rule)}</time></button><button type="button" class="dispatch-linked" data-jump-rule="${esc(next.rule.id)}" aria-label="查看下一条提醒详情">详情 ↘</button></div>` : '<span class="dispatch-no-next">无待发提醒</span>'}
      </div>
    </header>
    <div class="dispatch-layout">
      <div class="dispatch-labels" aria-hidden="true"><span class="dispatch-time">月份</span><span class="dispatch-events">短信 ${events.events.length}</span></div>
      <div class="dispatch-viewport" id="timelineViewport" role="region" aria-label="时间轴日期，可横向滚动">
        <div class="dispatch-plot" id="timelinePlot" data-lower="${lower}" data-range="${range}">
          <div class="dispatch-row events" aria-hidden="true"></div>
          <div class="dispatch-folio" id="timelineFolio" aria-hidden="true"></div>
          <div id="timelineTicks" aria-hidden="true"></div>
          ${milestoneMarkup}
          ${markers}
        </div>
      </div>
    </div>
    <div class="dispatch-foot">
      <div class="dispatch-legend"><span><i class="legend-diamond past" aria-hidden="true"></i>已发送</span><span><i class="legend-diamond replied" aria-hidden="true"></i>已回复</span><span><i class="legend-diamond" aria-hidden="true"></i>已启用</span><span><i class="legend-diamond paused" aria-hidden="true"></i>已暂停</span></div>
      <div class="dispatch-paging hidden" id="timelineScrollActions" aria-label="浏览更多日期"><button type="button" class="icon-button" data-action="timeline-earlier" aria-label="查看更早日期">‹</button><button type="button" class="icon-button" data-action="timeline-later" aria-label="查看更晚日期">›</button></div>
      <p class="dispatch-preview hidden" id="dragPreview" aria-live="polite"></p>
    </div>
  </section>`;
}

function fileRow(contract, type) {
  const file = contract.files[type];
  const isPdf = type === 'pdf';
  const label = isPdf ? '合同文件' : '用户手册';
  return `<div class="file">
    <span class="file-type" aria-hidden="true">${isPdf ? 'PDF' : 'DOC'}</span>
    <div class="file-details"><strong>${label}</strong>
      <small title="${esc(file?.name || '尚未上传')}">${esc(file?.name || '尚未上传')}</small>
    </div>
    <div class="file-actions">
      ${file ? `<button class="text-button" data-view="${type}" aria-label="${isPdf ? '查看 PDF 合同' : '下载 Word 用户手册'}">${isPdf ? '预览' : '下载'}</button>` : ''}
      <button class="text-button" data-upload="${type}" aria-label="${file ? '替换' : '上传'}${label}">${file ? '替换' : '上传'}</button>
    </div>
  </div>`;
}


function ruleRow(rule, contract, next) {
  const date = ruleDate(rule, contract);
  const sent = ruleSendRecord(contract,rule);
  const upcoming = next?.rule.id === rule.id;
  const trigger = rule.kind === 'custom' ? '指定日期' : `${esc(kinds[rule.kind] || '')} ${esc(rule.days)} 天`;
  const picked = highlighted?.type === 'rule' && highlighted.id === rule.id;
  let status = '已启用';
  if (sent) status = receiptLabels[receiptStatus(sent)];
  else if (!rule.enabled) status = reminderDue(rule,contract) ? '已关闭' : '已暂停';
  else if (date && date < today()) status = '待处理';
  else if (upcoming) status = '下一条';

  return `<article class="rule${!sent && !rule.enabled && reminderDue(rule,contract) ? ' is-closed' : ''}${picked ? ' is-located' : ''}" data-rule-row="${esc(rule.id)}" tabindex="0" aria-label="选择提醒：${esc(date || '未设置日期')}，${esc(rule.message)}">
    <div class="rule-date">
      ${date ? `<time datetime="${esc(date)}" title="${esc(date)}">${esc(compactDate(date))}</time>` : '未设置'}
      <small>${esc(ruleTime(rule))}</small><small>${trigger}</small>
    </div>
    <div class="rule-message">${esc(rule.message)}
      <small>${esc(effectivePhone(rule, contract) || '号码未设置')}<span class="recipient-source">${rule.recipient === 'default' ? '默认号码' : '自填号码'}</span></small>
    </div>
    <div class="rule-right">
      <span class="badge ${upcoming ? 'is-next' : !rule.enabled ? 'paused' : ''}">${status}</span>
      <div class="rule-actions">
        ${sent ? `<button class="text-button" data-open-history="${esc(sent.id)}">查看记录</button>` : `<button class="text-button" data-send-rule="${esc(rule.id)}" aria-label="模拟发送这条提醒">模拟发送</button>`}
        <button class="text-button" data-edit-rule="${esc(rule.id)}" aria-label="编辑这条提醒">编辑</button>
        <button class="text-button delete" data-delete-rule="${esc(rule.id)}" aria-label="删除这条提醒">删除</button>
      </div>
    </div>
  </article>`;
}

function detailsTime(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '时间未记录' : date.toLocaleString('zh-CN',{hour12:false});
}

function renderHistory(contract, records = historyRecords(contract)) {
  if (!records.length) return '<p class="panel-empty">还没有发送记录。</p>';
  return `<div id="sendHistory">${records.map(record => {
    const picked = highlighted?.type === 'history' && highlighted.id === record.id;
    return `<button type="button" class="history-row${picked ? ' is-located' : ''}" data-history-row="${esc(record.id)}" data-open-history="${esc(record.id)}">
      <span class="history-date">${esc(detailsTime(record.time))}<small>${esc(record.phone || '号码未记录')}</small></span>
      <span class="history-message">${esc(record.message)}</span>
      ${receiptBadge(record)}
    </button>`;
  }).join('')}</div>`;
}


function unresolvedReceiptFailures(contract) {
  const records = contract.history || [];
  const byId = new Map(records.map(record => [record.id, record]));
  const latestDelivery = new Map();
  for (const record of records) {
    if (receiptStatus(record) !== 'sent') continue;
    const key = dashboardRetryChain(record,byId);
    latestDelivery.set(key,Math.max(dashboardRecordTime(record),latestDelivery.get(key) ?? -Infinity));
  }
  const failures = new Map();
  for (const record of records) {
    if (!receiptRisks.has(receiptStatus(record))) continue;
    const key = dashboardRetryChain(record,byId);
    const time = dashboardRecordTime(record);
    const deliveredAt = latestDelivery.get(key);
    if (deliveredAt != null && deliveredAt >= time) continue;
    if (!failures.has(key) || time > dashboardRecordTime(failures.get(key))) failures.set(key,record);
  }
  return [...failures.values()].sort((a,b) => dashboardRecordTime(b)-dashboardRecordTime(a));
}

function updateReceiptAlert() {
  const entry = $('#receiptAlertToggle');
  const total = data.contracts.reduce((sum,contract) => sum + unresolvedReceiptFailures(contract).length,0);
  entry.classList.toggle('hidden',total === 0);
  entry.textContent = '发送失败 ' + total;
}

function renderAgenda(contract, next) {
  if (agendaPageContract !== contract.id) { agendaPageContract = contract.id; agendaPages = {planned:1,sent:1}; }
  const isPlanned = agenda === 'planned';
  const editingRule = form?.type === 'rule' || form?.type === 'send';
  const rules = contract.rules.slice().sort((a,b) => (ruleDate(a,contract) || '').localeCompare(ruleDate(b,contract) || '') || ruleTime(a).localeCompare(ruleTime(b)));
  const records = historyRecords(contract);
  const items = isPlanned ? rules : records;
  const pageCount = Math.max(1,Math.ceil(items.length / agendaPageSize));
  agendaPages[agenda] = Math.max(1,Math.min(agendaPages[agenda],pageCount));
  const page = agendaPages[agenda];
  const visible = items.slice((page-1)*agendaPageSize,page*agendaPageSize);
  const pendingRules = rules.filter(rule => !ruleSendRecord(contract,rule));
  const enabledCount = pendingRules.filter(rule => rule.enabled).length;
  const pausedCount = pendingRules.filter(rule => !rule.enabled && !reminderDue(rule,contract)).length;
  const needsFollowup = unresolvedReceiptFailures(contract);
  return `<section class="control-column" aria-label="短信安排">
    <div class="section-head">
      <div class="agenda-tabs" aria-label="安排和发送记录">
        <button id="plannedTab" type="button" class="agenda-tab ${isPlanned ? 'selected' : ''}" aria-pressed="${isPlanned}" data-agenda="planned">短信安排 <span>${rules.length}</span></button>
        <button id="sentTab" type="button" class="agenda-tab ${isPlanned ? '' : 'selected'}" aria-pressed="${!isPlanned}" data-agenda="sent">已发送 <span>${records.length}</span></button>
      </div>
      <div class="section-actions">
        ${isPlanned ? '<button class="button secondary small" data-action="new-rule">＋ 添加提醒</button>' : ''}
        <button class="button small" data-action="send-now">模拟发送</button>
      </div>
    </div>
    ${needsFollowup.length ? `<div class="receipt-warning"><span>${needsFollowup.length} 条短信发送失败，待跟进</span><button type="button" class="text-button" data-open-history="${esc(needsFollowup[0].id)}">查看详情</button></div>` : ''}
    ${editingRule ? ruleForm(contract.rules.find(rule => rule.id === form.id), contract, form.type === 'send') : ''}
    <div class="rule-list">${isPlanned ? (visible.length ? visible.map(rule => ruleRow(rule,contract,next)).join('') : '<div class="panel-empty">还没有提醒。</div>') : renderHistory(contract,visible)}</div>
    <div id="deletePrompt"></div>
    <div class="agenda-footer">
    ${isPlanned && rules.length ? `<div class="agenda-overview" aria-label="提醒概况"><span>已启用 <strong>${enabledCount}</strong></span><span>已暂停 <strong>${pausedCount}</strong></span><span class="overview-next">${next ? `下一条 <strong>${esc(next.date)} · ${esc(ruleTime(next.rule))}</strong>` : '暂无待发提醒'}</span></div>` : ''}
    <p class="notice">归档合同不会暂停已启用的提醒。</p>
    ${`<nav class="agenda-pagination" aria-label="${isPlanned ? '短信安排' : '已发送记录'}分页"><span>共 ${items.length} 条 · 第 ${page} / ${pageCount} 页</span><button type="button" class="button secondary small" data-agenda-page="${page-1}" aria-label="上一页" ${page === 1 ? 'disabled' : ''}>‹</button><button type="button" class="button secondary small" data-agenda-page="${page+1}" aria-label="下一页" ${page === pageCount ? 'disabled' : ''}>›</button></nav>`}
    </div>
  </section>`;
}

function detail(contract) {
  const state = status(contract);
  const now = today();
  const next = nextReminder(contract,now);
  const metadata = [contract.number,contract.category].filter(Boolean);
  return `<header class="detail-header">
    <div class="detail-heading">
      <div class="detail-meta">
        <span class="status-dot ${state.kind}">${state.name}</span>${contract.archived ? '<span class="archived-badge">已归档</span>' : ''}
        ${metadata.length ? `<span class="record-number">${esc(metadata.join(' / '))}</span>` : ''}
      </div>
      <h1>${esc(contract.name)}</h1><p class="institution">${esc(contract.institution || '机构尚未登记')}</p>
    </div>
    ${form?.type !== 'contractEdit' ? `<div class="detail-header-side"><div class="detail-actions">
      ${contract.archived ? '<button class="button secondary" data-action="restore-contract">恢复合同</button>' : ['pending','overdue'].includes(state.kind) ? '<button class="button secondary" data-action="archive-contract" title="归档不会暂停已启用的提醒">归档</button>' : ''}
      <button class="button secondary" data-action="edit-contract">编辑合同</button>
    </div><div class="header-files" aria-label="合同文件与用户手册">${fileRow(contract,'pdf')}${fileRow(contract,'word')}</div></div>` : ''}
  </header>
  ${form?.type === 'contractEdit' ? contractForm(contract) : ''}
  ${timeline(contract,state,next,now)}
  <div class="contract-body">
    ${renderAgenda(contract,next)}
    <div class="workspace-context-rail">
      ${contactPanel(contract)}
      ${contractFacts(contract)}
    </div>
  </div>`;
}

function renderWorkspace() {
  const contract = current();
  const creating = form?.type === 'contractNew';
  const workspace = $('#workspace');
  $('#workspaceContext').textContent = creating ? '新建合同' : contract?.name || '未打开合同';
  $('#closeContract').classList.toggle('hidden', !creating && !contract);
  workspace.classList.toggle('idle', !creating && !contract);
  workspace.classList.toggle('reader-layout', Boolean(reader));
  $('#workspaceScroll').classList.toggle('reading', Boolean(reader));
  workspace.innerHTML = reader ? readerContent(reader) : creating ? contractForm(null) : contract ? detail(contract) : empty();
  updateShortcutLabels();
  layoutTimeline(timelineZoom, false);
  updateReceiptAlert();
  bindForms();
  workspace.querySelectorAll('form').forEach(editor => {
    editor.addEventListener('input', () => { dirty = true; });
  });
}

function normalizedPhone(value) {
  return value.trim().replace(/[\s()-]/g, '');
}

function validPhone(value) {
  return /^\+?\d{7,15}$/.test(normalizedPhone(value));
}

function bindForms() {
  const contractFormElement = $('#contractForm');
  if (contractFormElement) contractFormElement.onsubmit = saveContract;
  const messageFormElement = $('#ruleForm');
  if (!messageFormElement) return;

  const kindSelect = $('#ruleKind');
  if (kindSelect) kindSelect.onchange = () => {
    const custom = kindSelect.value === 'custom';
    $('#daysField').classList.toggle('hidden', custom);
    $('#dateField').classList.toggle('hidden', !custom);
    messageFormElement.elements.days.required = !custom;
    messageFormElement.elements.date.required = custom;
  };

  $('#recipientMode').onchange = () => {
    const useDefault = $('#recipientMode').value === 'default';
    $('#defaultPhoneField').classList.toggle('hidden', !useDefault);
    $('#customPhoneField').classList.toggle('hidden', useDefault);
    messageFormElement.elements.phone.required = !useDefault;
  };
  messageFormElement.onsubmit = form.type === 'send' ? sendDemoMessage : saveRule;
}

async function saveContract(event) {
  event.preventDefault();
  if (saving) return;
  const editor = event.currentTarget;
  const fields = editor.elements;
  const contact = {
    name: fields.contactName.value.trim(),
    role: fields.contactRole.value.trim(),
    phone: normalizedPhone(fields.contactPhone.value)
  };
  const changes = {
    name: fields.name.value.trim(),
    institution: fields.institution.value.trim(),
    start: fields.start.value,
    end: fields.end.value,
    number: fields.number.value.trim(),
    category: fields.category.value,
    ourParty: fields.ourParty.value.trim(),
    department: fields.department.value.trim(),
    signedDate: fields.signedDate.value,
    amount: fields.amount.value,
    paymentTerms: fields.paymentTerms.value.trim(),
    description: fields.description.value.trim(),
    contact
  };
  if (!changes.name || (form.type === 'contractNew' && !changes.institution)) {
    toast('请填写合同名称和机构名称');
    return;
  }
  if (changes.end < changes.start) {
    toast('结束日期不能早于开始日期');
    return;
  }
  if (contact.phone && !validPhone(contact.phone)) {
    toast('请检查默认短信号码');
    fields.contactPhone.focus();
    return;
  }
  if (form.type === 'contractNew') {
    const submit = editor.querySelector('[type="submit"]');
    saving = true;
    submit.disabled = true;
    try {
      if (!await createContract(changes, fields)) return;
    } catch {
      toast('附件未保存，请检查浏览器存储空间后重试');
      return;
    } finally {
      saving = false;
      submit.disabled = false;
    }
  } else {
    const contract = current();
    const selectedFiles = [
      ['pdf',fields.pdfAttachment.files[0],/\.pdf$/i],
      ['word',fields.wordAttachment.files[0],/\.docx?$/i]
    ].filter(([,file]) => file);
    if (selectedFiles.some(([,file,format]) => !format.test(file.name))) {
      toast('合同文件请选 PDF，用户手册请选 Word');
      return;
    }
    const submit = editor.querySelector('[type="submit"]');
    saving = true;
    submit.disabled = true;
    try {
      const oldEntries = await Promise.all(selectedFiles.map(async ([type]) => [contract.id+':'+type, await getFile(contract.id+':'+type) || null]));
      const entries = selectedFiles.map(([type,file]) => [contract.id+':'+type,file]);
      if (entries.length) await writeAttachments(entries);
      const previous = { ...contract };
      const files = { ...contract.files };
      for (const [type,file] of selectedFiles) files[type] = { name:file.name };
      Object.assign(contract, changes, {files});
      if (!persist()) {
        Object.assign(contract, previous);
        if (oldEntries.length) await writeAttachments(oldEntries);
        return;
      }
    } catch {
      toast('附件保存失败，请检查浏览器存储空间后重试');
      return;
    } finally {
      saving = false;
      submit.disabled = false;
    }
  }
  finishEdit('合同已保存', true);
  $('#workspaceScroll').scrollTop = 0;
}


async function createContract(changes, fields) {
  const files = [
    ['pdf', fields.pdfAttachment.files[0], /\.pdf$/i],
    ['word', fields.wordAttachment.files[0], /\.docx?$/i]
  ].filter(([, file]) => file);
  if (files.some(([, file, format]) => !format.test(file.name))) {
    toast('合同文件请选 PDF，用户手册请选 Word');
    return false;
  }
  const contract = { id: uid(), ...changes, rules: [], files: {} };
  const entries = files.map(([type, file]) => {
    contract.files[type] = { name: file.name };
    return [contract.id + ':' + type, file];
  });
  if (entries.length) await writeAttachments(entries);
  data.contracts.push(contract);
  if (!persist()) {
    data.contracts.pop();
    if (entries.length) await writeAttachments(entries.map(([key]) => [key, null]));
    return false;
  }
  selected = contract.id;
  data.lastOpenContract = contract.id;
  persist();
  return true;
}

async function writeAttachments(entries) {
  const database = await db();
  try {
    await new Promise((resolve, reject) => {
      const tx = database.transaction('files', 'readwrite');
      const storage = tx.objectStore('files');
      tx.oncomplete = resolve;
      tx.onabort = () => reject(tx.error);
      for (const [key,file] of entries) {
        if (file) storage.put(file,key);
        else storage.delete(key);
      }
    });
  } finally {
    database.close();
  }
}
function readMessage(formElement, previousRule) {
  const fields = formElement.elements;
  const recipient = fields.recipient.value;
  const phone = recipient === 'default' ? '' : normalizedPhone(fields.phone.value);
  const message = fields.message.value.trim();
  const target = recipient === 'default' ? current().contact?.phone || '' : phone;
  const unchangedLegacy = previousRule && !previousRule.recipient && phone === previousRule.phone;
  if (!validPhone(target) && !unchangedLegacy) {
    toast(recipient === 'default' ? '请先设置默认号码，或改用自填号码' : '请填写有效的接收号码');
    if (recipient === 'custom') fields.phone.focus();
    return null;
  }
  if (!message) {
    toast('请输入短信内容');
    fields.message.focus();
    return null;
  }
  return { recipient, phone, message };
}

function saveRule(event) {
  event.preventDefault();
  const fields = event.currentTarget.elements;
  const contract = current();
  const previous = contract.rules;
  const oldRule = previous.find(rule => rule.id === form.id);
  const message = readMessage(event.currentTarget, oldRule);
  if (!message) return;
  const rule = {
    id: oldRule?.id || uid(),
    ...message,
    kind: fields.kind.value,
    days: Number(fields.days.value),
    date: fields.date.value,
    time: fields.sendTime.value,
    enabled: fields.enabled.value === 'true'
  };
  if (oldRule && !oldRule.recipient && !validPhone(message.phone) && message.phone === oldRule.phone) {
    delete rule.recipient;
  }
  contract.rules = oldRule ? previous.map(item => item.id === oldRule.id ? rule : item) : [...previous, rule];
  if (!persist()) {
    contract.rules = previous;
    return;
  }
  agendaPages.planned = Math.floor(contract.rules.slice().sort((a,b) => (ruleDate(a,contract) || '').localeCompare(ruleDate(b,contract) || '') || ruleTime(a).localeCompare(ruleTime(b))).findIndex(item => item.id === rule.id) / agendaPageSize) + 1;
  finishEdit('提醒已保存');
}

function sendDemoMessage(event) {
  event.preventDefault();
  const contract = current();
  const message = readMessage(event.currentTarget);
  if (!message) return;
  const previous = contract.history;
  const rule = contract.rules.find(item => item.id === form.id);
  if (rule && ruleSendRecord(contract,rule)) {
    toast('这条安排已有发送记录');
    return;
  }
  const record = {
    id: uid(),
    batchId:'B-'+uid(),
    deliveryStatus:'sent',
    time: new Date().toISOString(),
    phone: effectivePhone(message, contract),
    message: message.message,
    replies: [],
    ...(rule ? { ruleId:rule.id, plannedDate:ruleDate(rule,contract) } : {})
  };
  contract.history = [record, ...(previous || [])];
  if (!persist()) {
    contract.history = previous;
    return;
  }
  agenda = 'sent';
  agendaPages.sent = 1;
  highlighted = { type:'history', id:record.id };
  finishEdit('已添加模拟记录，未发送真实短信');
  findEventElement('[data-history-row]','historyRow',record.id)?.scrollIntoView({ block:'nearest' });
}

function finishEdit(message, updateList = false) {
  form = null;
  dirty = false;
  reconcileDueReminders();
  if (updateList) renderList();
  withWorkspacePosition();
  toast(message);
}

function readerContent(file) {
  return `<div class="reader-toolbar">
    <strong title="${esc(file.name)}">${esc(file.name)}</strong>
    <div class="reader-pagination" aria-label="PDF 分页">
      <button class="icon-button" data-action="pdf-previous" aria-label="上一页" disabled>‹</button>
      <span id="pdfPage" aria-live="polite">—</span>
      <button class="icon-button" data-action="pdf-next" aria-label="下一页" disabled>›</button>
    </div>
    <div class="reader-actions">
      <a class="text-button" href="${previewUrl}" download="${esc(file.name)}">下载 PDF</a>
      <button class="button secondary small" data-action="close-preview">返回中控</button>
    </div>
  </div>
  <div class="reader-stage" id="readerStage"><p id="pdfStatus" role="status">正在打开 PDF…</p></div>`;
}

let pdfLibrary;
async function inflateAsset(base64) {
  const bytes = Uint8Array.from(atob(base64), char => char.charCodeAt(0));
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

async function loadPdfLibrary() {
  // Load the packaged renderer only when opening a PDF. No CDN is needed.
  if (!window.arcfolioPdf) await new Promise((resolve,reject)=>{
    const script = document.createElement('script');
    script.src = './vendor/pdf-assets.js';
    script.onload = resolve;
    script.onerror = () => reject(Error('PDF 组件未能载入'));
    document.head.append(script);
  });
  const assets = window.arcfolioPdf;
  const [moduleBytes, workerBytes] = await Promise.all([inflateAsset(assets.module), inflateAsset(assets.worker)]);
  const moduleUrl = URL.createObjectURL(new Blob([moduleBytes], { type:'text/javascript' }));
  try {
    const library = await import(moduleUrl);
    library.GlobalWorkerOptions.workerSrc = URL.createObjectURL(new Blob([workerBytes], { type:'text/javascript' }));
    return { library, resources:assets.resources };
  } finally {
    URL.revokeObjectURL(moduleUrl);
  }
}

async function openPdf(file, state) {
  try {
    pdfLibrary ||= loadPdfLibrary();
    const { library, resources } = await pdfLibrary;
    if (reader !== state) return;
    async function getResource(name) {
      if (!Object.hasOwn(resources, name)) throw new Error('Unknown PDF resource');
      return inflateAsset(resources[name]);
    }
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (reader !== state) return;
    state.loadingTask = library.getDocument({
      data: bytes,
      useWorkerFetch:false,
      isEvalSupported:false,
      CMapReaderFactory: class {
        async fetch({name}) { return { cMapData:await getResource(name+'.bcmap'), compressionType:1 }; }
      },
      StandardFontDataFactory: class {
        fetch({filename}) { return getResource(filename); }
      }
    });
    state.document = await state.loadingTask.promise;
    if (reader === state) await drawPdfPage(1);
  } catch {
    if (reader === state) $('#pdfStatus').textContent = '此 PDF 无法在这里显示，可下载后打开。';
  }
}

async function drawPdfPage(number) {
  const state = reader;
  if (!state?.document || state.drawing || number < 1 || number > state.document.numPages) return;
  const stage = $('#readerStage');
  state.drawing = true;
  const previous = $('[data-action="pdf-previous"]');
  const next = $('[data-action="pdf-next"]');
  previous.disabled = next.disabled = true;
  try {
    const page = await state.document.getPage(number);
    if (reader !== state) return;
    const natural = page.getViewport({ scale:1 });
    const available = Math.max(230, stage.clientWidth - 34);
    const width = Math.min(available, 850);
    const scale = Math.min(width / natural.width, 1450 / Math.max(natural.width, natural.height));
    const pixels = page.getViewport({ scale:scale * Math.min(window.devicePixelRatio || 1, 2) });
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(pixels.width);
    canvas.height = Math.ceil(pixels.height);
    canvas.style.width = String(Math.ceil(natural.width * scale)) + 'px';
    canvas.setAttribute('aria-label', 'PDF 第 ' + number + ' 页');
    canvas.setAttribute('role', 'img');
    const task = page.render({ canvasContext:canvas.getContext('2d'), viewport:pixels });
    state.renderTask = task;
    await task.promise;
    if (reader !== state) return;
    state.page = number;
    stage.replaceChildren(canvas);
    $('#pdfPage').textContent = number + ' / ' + state.document.numPages;
    $('#workspaceScroll').scrollTop = 0;
    page.cleanup();
  } catch {
    if (reader === state) stage.textContent = '此页无法显示，可下载 PDF 查看。';
  } finally {
    state.renderTask = null;
    state.drawing = false;
    if (reader === state) {
      previous.disabled = !state.page || state.page <= 1;
      next.disabled = !state.page || state.page >= state.document.numPages;
    }
  }
}

const onMac = /Mac|iPhone|iPad/.test(navigator.platform);
function updateShortcutLabels() {
  document.querySelectorAll('.shortcut').forEach(label => {
    label.textContent = onMac ? '⌘ K' : 'Ctrl K';
  });
}

function focusSearch() {
  $('#search').focus();
  $('#search').select();
}

function openContract(id) {
  if (saving) return;
  if (dirty) {
    toast('请先保存或取消当前编辑');
    return;
  }
  releaseReader();
  selected = id;
  data.lastOpenContract = id;
  persist();
  highlighted = null;
  agenda = 'planned';
  form = null;
  renderList();
  renderWorkspace();
  $('#workspaceScroll').scrollTop = 0;
  revealTimelineToday();
  $('#contractList').querySelector('.selected')?.focus({ preventScroll: true });
}

document.addEventListener('keydown', event => {
  if (historyDialog.open || receiptImportDialog.open) return;
  if ((event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === 'k') {
    event.preventDefault();
    focusSearch();
  }
});

$('#search').addEventListener('keydown', event => {
  if (event.isComposing || !['Enter', 'ArrowDown'].includes(event.key)) return;
  const first = $('#contractList').querySelector('[data-open]');
  if (!first) return;
  event.preventDefault();
  if (event.key === 'Enter') openContract(first.dataset.open);
  else first.focus();
});

$('#contractList').addEventListener('keydown', event => {
  const row = event.target.closest('[data-open]');
  if (!row || !['ArrowDown', 'ArrowUp'].includes(event.key)) return;
  event.preventDefault();
  const rows = Array.from($('#contractList').querySelectorAll('[data-open]'));
  const index = rows.indexOf(row);
  if (event.key === 'ArrowDown') rows[index + 1]?.focus();
  else if (index > 0) rows[index - 1].focus();
  else focusSearch();
});


function hideContractMenu(restoreFocus = false) {
  const menu = $('#contractContextMenu');
  const previousId = contextContractId;
  const trigger = contextMenuTrigger;
  trigger?.setAttribute('aria-expanded','false');
  menu.classList.add('hidden');
  menu.innerHTML = '';
  contextContractId = null;
  contextMenuTrigger = null;
  if (restoreFocus && previousId) {
    (trigger?.isConnected ? trigger : findEventElement('[data-open]','open',previousId))?.focus({ preventScroll:true });
  }
}

function showContractMenu(id, x, y, trigger = null) {
  const contract = data.contracts.find(item => item.id === id);
  if (!contract || saving) return;
  hideContractMenu();
  contextContractId = id;
  contextMenuTrigger = trigger;
  trigger?.setAttribute('aria-expanded','true');
  const menu = $('#contractContextMenu');
  const eligible = ['pending','overdue'].includes(status(contract).kind);
  menu.innerHTML = contract.archived
    ? '<button role="menuitem" type="button" data-context-action="restore">恢复到我的合同</button>'
    : eligible
      ? '<button role="menuitem" type="button" data-context-action="archive">归档合同（提醒仍启用）</button>'
      : '<div class="context-hint">未开始或已超时的合同可以归档</div>';
  menu.classList.remove('hidden');
  const rect = menu.getBoundingClientRect();
  menu.style.left = Math.max(5, Math.min(x, window.innerWidth - rect.width - 5)) + 'px';
  menu.style.top = Math.max(5, Math.min(y, window.innerHeight - rect.height - 5)) + 'px';
  (menu.querySelector('button') || menu).focus({ preventScroll:true });
}

function setLibraryView(view) {
  if (view === libraryView || saving) return;
  if (dirty) {
    toast('请先保存或取消当前编辑');
    return;
  }
  hideContractMenu();
  releaseReader();
  libraryView = view;
  filter = 'all';
  query = '';
  $('#search').value = '';
  const list = data.contracts.filter(item => Boolean(item.archived) === (view === 'archived'));
  selected = list[0]?.id || null;
  form = null;
  highlighted = null;
  agenda = 'planned';
  renderList();
  renderWorkspace();
  $('#workspaceScroll').scrollTop = 0;
  revealTimelineToday();
}

function changeArchive(id, archive) {
  const contract = data.contracts.find(item => item.id === id);
  if (!contract || saving) return;
  if (dirty) {
    toast('请先保存或取消当前编辑');
    return;
  }
  if (archive && !['pending','overdue'].includes(status(contract).kind)) {
    toast('未开始或已超时的合同可以归档');
    return;
  }
  if (Boolean(contract.archived) === archive) return;
  const previous = contract.archived;
  const previousLastOpen = data.lastOpenContract;
  const movingOpenContract = selected === id;
  contract.archived = archive;
  const replacement = movingOpenContract
    ? data.contracts.find(item => Boolean(item.archived) === (libraryView === 'archived'))?.id || null
    : selected;
  if (movingOpenContract) data.lastOpenContract = replacement;
  if (!persist()) {
    if (previous === undefined) delete contract.archived;
    else contract.archived = previous;
    if (previousLastOpen === undefined) delete data.lastOpenContract;
    else data.lastOpenContract = previousLastOpen;
    return;
  }
  hideContractMenu();
  if (movingOpenContract) {
    releaseReader();
    selected = replacement;
    form = null;
    highlighted = null;
    agenda = 'planned';
  }
  renderList();
  if (movingOpenContract) {
    renderWorkspace();
    $('#workspaceScroll').scrollTop = 0;
    revealTimelineToday();
  }
  document.querySelector('.library-section[aria-pressed="true"]')?.focus({ preventScroll:true });
  toast(archive ? '已归档；已启用的提醒不会暂停' : '已恢复到我的合同');
}

$('#contractList').addEventListener('contextmenu', event => {
  const row = event.target.closest('[data-open], [data-contract-menu]');
  if (!row) return;
  event.preventDefault();
  showContractMenu(row.dataset.open || row.dataset.contractMenu,event.clientX,event.clientY,row);
});

$('#contractList').addEventListener('click', event => {
  const archive = event.target.closest('[data-contract-archive]');
  const remove = event.target.closest('[data-contract-delete]');
  if (archive) {
    const contract = data.contracts.find(item => item.id === archive.dataset.contractArchive);
    if (contract) changeArchive(contract.id, !contract.archived);
  } else if (remove) openDeleteContract(remove.dataset.contractDelete);
});

function openDeleteContract(id) {
  const contract = data.contracts.find(item => item.id === id);
  if (!contract || saving) return;
  if (dirty) { toast('请先保存或取消当前编辑'); return; }
  hideContractMenu();
  const dialog = $('#deleteContractDialog');
  dialog.innerHTML = `<header class="sms-dialog-head"><h2 id="deleteContractTitle">删除合同</h2></header>
    <div class="sms-dialog-body"><p>确定删除 <strong>${esc(contract.name)}</strong>？合同档案、提醒、短信记录和附件将一并删除，无法恢复。</p>
    <label for="deleteContractConfirm">请输入“确认”以继续<input id="deleteContractConfirm" type="text" maxlength="2" autocomplete="off" placeholder="输入确认"></label>
    <div class="delete-actions"><button type="button" class="button" data-delete-cancel>取消</button><button type="button" class="button delete-confirm" data-delete-confirm disabled>删除合同</button></div></div>`;
  const input = dialog.querySelector('#deleteContractConfirm');
  const confirmButton = dialog.querySelector('[data-delete-confirm]');
  const update = () => { confirmButton.disabled = input.value !== '确认'; };
  input.addEventListener('input', update);
  input.addEventListener('paste', event => event.preventDefault());
  input.addEventListener('drop', event => event.preventDefault());
  dialog.oncancel = event => { if (saving) event.preventDefault(); };
  dialog.querySelector('[data-delete-cancel]').onclick = () => dialog.close();
  confirmButton.onclick = async () => {
    if (input.value !== '确认' || saving) return;
    saving = true;
    confirmButton.disabled = true;
    const cancel = dialog.querySelector('[data-delete-cancel]');
    cancel.disabled = true;
    const keys = [id + ':pdf', id + ':word'];
    const oldContracts = data.contracts;
    const oldLastOpen = data.lastOpenContract;
    let attachments;
    try {
      attachments = await Promise.all(keys.map(key => getFile(key)));
      await writeAttachments(keys.map(key => [key, null]));
      data.contracts = data.contracts.filter(item => item.id !== id);
      const removedCurrent = selected === id;
      const replacement = removedCurrent ? data.contracts.find(item => Boolean(item.archived) === (libraryView === 'archived'))?.id || null : selected;
      if (removedCurrent || data.lastOpenContract === id) data.lastOpenContract = replacement;
      if (!persist()) {
        data.contracts = oldContracts;
        if (oldLastOpen === undefined) delete data.lastOpenContract; else data.lastOpenContract = oldLastOpen;
        await writeAttachments(keys.map((key, index) => [key, attachments[index]]));
        return;
      }
      if (removedCurrent) {
        releaseReader(); selected = replacement; form = null; highlighted = null; agenda = 'planned';
      }
      dialog.close();
      renderList();
      if (removedCurrent) { renderWorkspace(); $('#workspaceScroll').scrollTop = 0; revealTimelineToday(); }
      if (!$('#reminderOverviewPanel').hidden) renderReminderOverview();
      toast('合同已删除');
    } catch (error) {
      data.contracts = oldContracts;
      if (oldLastOpen === undefined) delete data.lastOpenContract; else data.lastOpenContract = oldLastOpen;
      toast('删除失败，请检查浏览器存储');
    } finally {
      saving = false;
      cancel.disabled = false;
      update();
    }
  };
  dialog.showModal();
  input.focus();
}

$('#contractList').addEventListener('keydown', event => {
  const row = event.target.closest('[data-open], [data-contract-menu]');
  if (!row || !(event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10'))) return;
  event.preventDefault();
  const bounds = row.getBoundingClientRect();
  showContractMenu(row.dataset.open || row.dataset.contractMenu,bounds.left + 14,bounds.bottom - 4,row);
});

$('#contractContextMenu').addEventListener('click', event => {
  const action = event.target.closest('[data-context-action]')?.dataset.contextAction;
  if (action && contextContractId) changeArchive(contextContractId,action === 'archive');
});

document.addEventListener('pointerdown', event => {
  if (!event.target.closest('#contractContextMenu') && !event.target.closest('[data-contract-menu]')) hideContractMenu();
});

document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !$('#contractContextMenu').classList.contains('hidden')) {
    event.preventDefault();
    hideContractMenu(true);
  }
});

$('#contractList').addEventListener('scroll', () => hideContractMenu(), { passive:true });
window.addEventListener('resize', () => hideContractMenu());

$('#search').oninput=e=>{query=e.target.value;renderList()};$('#filters').onclick=e=>{let b=e.target.closest('[data-filter]');if(b){filter=b.dataset.filter;renderList()}};$('#newContract').onclick = startContract;
function releaseReader() {
  reader?.renderTask?.cancel();
  reader?.loadingTask?.destroy().catch(() => {});
  if (previewUrl) URL.revokeObjectURL(previewUrl);
  previewUrl = null;
  reader = null;
}

function openEditor(type, id) {
  form = { type, id };
  if (type === 'rule' || type === 'send') agenda = 'planned';
  withWorkspacePosition();
  const editor = $('#contractForm') || $('#ruleForm');
  editor?.scrollIntoView({ block: 'nearest' });
  editor?.querySelector('input:not([type=hidden]),select')?.focus({ preventScroll: true });
}

function showDeletePrompt(id) {
  const prompt = $('#deletePrompt');
  prompt.innerHTML = '<div class="form-panel"><strong>删除这条提醒？</strong><div class="form-actions"><button class="button danger small" data-action="confirm-delete" data-id="' + esc(id) + '">确认删除</button><button class="button secondary small" data-action="cancel-delete">取消</button></div></div>';
  prompt.scrollIntoView({ block: 'nearest' });
}

function deleteRule(id) {
  const contract = current();
  const previous = contract.rules;
  contract.rules = previous.filter(rule => rule.id !== id);
  if (!persist()) {
    contract.rules = previous;
    return;
  }
  finishEdit('提醒已删除');
}

function chooseFile(type) {
  uploadType = type;
  uploadContractId = selected;
  const input = $('#fileInput');
  input.accept = type === 'pdf' ? '.pdf,application/pdf' : '.doc,.docx,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  input.value = '';
  input.click();
}

async function viewFile(button) {
  const id = selected;
  const type = button.dataset.view;
  try {
    const attachment = current()?.files[type];
    const file = await getFile(id + ':' + type);
    if (selected !== id || !button.isConnected) return;
    if (!file) {
      toast('找不到本地文件，请重新上传');
      return;
    }
    if (type === 'pdf') {
      releaseReader();
      previewUrl = URL.createObjectURL(file.type === 'application/pdf' ? file : new Blob([file], { type:'application/pdf' }));
      reader = { name: file.name };
      renderWorkspace();
      $('#workspaceScroll').scrollTop = 0;
      $('[data-action="close-preview"]').focus();
      void openPdf(file, reader);
    } else {
      const url = URL.createObjectURL(file);
      const link = document.createElement('a');
      link.href = url;
      link.download = file.name;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    }
  } catch {
    toast('无法打开本地文件，请重新上传');
  }
}

document.addEventListener('click', event => {
  const button = event.target.closest('button');
  const ruleRow = event.target.closest('[data-rule-row]');
  if (ruleRow && !button && !saving) return locateRule(ruleRow.dataset.ruleRow);
  if (!button || saving) return;
  if (button.dataset.action === 'close-history') return historyDialog.close();
  if (button.dataset.action === 'view-receipt-alert') {
    $('#dashboardScope').value = 'all';
    $('#dashboardPeriod').value = 'all';
    $('#dashboardDeliveryFilter').value = 'attention';
    dashboardTrigger.click();
    return;
  }
  if (button.dataset.openHistory) return openHistory(button.dataset.openHistory,button);
  if (button.dataset.timelineRule) {
    const id = button.dataset.timelineRule;
    if (suppressTimelineClick === id && event.detail > 0) {
      suppressTimelineClick = null;
      return;
    }
    suppressTimelineClick = null;
    return locateRule(id);
  }
  if (button.dataset.agenda) {
    if (setAgenda(button.dataset.agenda)) (agenda === 'planned' ? $('#plannedTab') : $('#sentTab'))?.focus();
    return;
  }
  if (button.dataset.agendaPage) {
    if (dirty || form) { toast('请先保存或取消当前编辑'); return; }
    agendaPages[agenda] = Number(button.dataset.agendaPage);
    withWorkspacePosition();
    document.querySelector('[data-agenda-page]:not(:disabled)')?.focus({preventScroll:true});
    return;
  }
  const actionsThatReplaceEditor = ['close-contract', 'edit-contract', 'edit-contact', 'new-rule', 'send-now', 'confirm-delete'];
  const { action, open, editRule, sendRule, deleteRule: deletion, upload, view } = button.dataset;
  if (button.dataset.libraryView) return setLibraryView(button.dataset.libraryView);
  if (open) return openContract(open);
  if (action === 'archive-contract') return changeArchive(selected,true);
  if (action === 'restore-contract') return changeArchive(selected,false);
  if (dirty && (editRule || sendRule || deletion || upload || view || actionsThatReplaceEditor.includes(action))) {
    toast('请先保存或取消当前编辑');
    return;
  }
  if (editRule) return openEditor('rule', editRule);
  if (sendRule) return openEditor('send', sendRule);
  if (deletion) return showDeletePrompt(deletion);
  if (upload) return chooseFile(upload);
  if (view) return void viewFile(button);
  if (button.dataset.jumpRule) locateRule(button.dataset.jumpRule);
  if (action === 'timeline-zoom-out' && !drag) animateTimelineZoom(zoomFromControl(controlFromZoom(timelineZoom) - 70));
  if (action === 'timeline-zoom-in' && !drag) animateTimelineZoom(zoomFromControl(controlFromZoom(timelineZoom) + 70));
  if (action === 'timeline-fit' && !drag) animateTimelineZoom(1);
  if (action === 'timeline-center-next') centerTimelineRule(button.dataset.id);
  if (action === 'timeline-earlier') scrollTimeline(-1);
  if (action === 'timeline-later') scrollTimeline(1);
  if (action === 'start-contract') startContract();
  if (action === 'focus-search') focusSearch();
  if (action === 'edit-contract' || action === 'edit-contact') {
    openEditor('contractEdit');
    if (action === 'edit-contact') $('#contractForm').elements.contactName.focus();
  }
  if (action === 'new-rule') openEditor('rule', 'new');
  if (action === 'send-now') openEditor('send', 'new');
  if (action === 'cancel-delete') $('#deletePrompt').innerHTML = '';
  if (action === 'confirm-delete') deleteRule(button.dataset.id);
  if (action === 'cancel-form') {
    form = null;
    dirty = false;
    renderWorkspace();
  }
  if (action === 'pdf-previous') void drawPdfPage(reader?.page - 1);
  if (action === 'pdf-next') void drawPdfPage(reader?.page + 1);
  if (action === 'close-preview') {
    releaseReader();
    renderWorkspace();
    $('[data-view="pdf"]')?.focus();
  }
  if (action === 'close-contract') {
    releaseReader();
    selected = null;
    form = null;
    renderList();
    renderWorkspace();
    $('#workspaceScroll').scrollTop = 0;
    focusSearch();
  }
});

document.addEventListener('keydown', event => {
  const row = event.target.closest('[data-rule-row]');
  if (!row || event.target !== row || saving || !['Enter',' '].includes(event.key)) return;
  event.preventDefault();
  locateRule(row.dataset.ruleRow);
});
function db(){return new Promise((resolve,reject)=>{let req=indexedDB.open('arcfolio-public-demo-files-v1',1);req.onupgradeneeded=()=>req.result.createObjectStore('files');req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error)})}async function putFile(k,file){let d=await db();return new Promise((resolve,reject)=>{let tx=d.transaction('files','readwrite');tx.objectStore('files').put(file,k);tx.oncomplete=()=>{d.close();resolve()};tx.onerror=()=>{d.close();reject(tx.error)}})}async function getFile(k){let d=await db();return new Promise((resolve,reject)=>{let tx=d.transaction('files','readonly'),q=tx.objectStore('files').get(k);q.onsuccess=()=>{d.close();resolve(q.result)};q.onerror=()=>{d.close();reject(q.error)}})}
$('#fileInput').onchange=async e=>{let f=e.target.files[0],type=uploadType,c=data.contracts.find(x=>x.id===uploadContractId);if(!f||!c)return;if(!(type==='pdf'?/\.pdf$/i.test(f.name):/\.docx?$/i.test(f.name))){toast(type==='pdf'?'请选择 PDF 文件':'请选择 Word 文件');return}try{await putFile(c.id+':'+type,f);c.files[type]={name:f.name};persist();if(selected===c.id&&!reader&&!dirty)renderWorkspace();toast('文件已保存在当前浏览器')}catch{toast('文件保存失败，请检查浏览器存储空间')}};

const transferFields = [
  { key:'number', title:'合同编号', required:true, aliases:['编号'], max:60 },
  { key:'name', title:'合同名称', required:true, aliases:['名称'], max:120 },
  { key:'institution', title:'合同机构', required:true, aliases:['机构','机构名称','合同机构名称','对方机构名称','对方机构'], max:150 },
  { key:'start', title:'开始日期', required:true, aliases:['开始','合同开始日期'], date:true },
  { key:'end', title:'结束日期', required:true, aliases:['结束','合同结束日期'], date:true },
  { key:'category', title:'合同类型', aliases:['类别','分类'], max:30 },
  { key:'ourParty', title:'我方签约主体', aliases:['签约主体','我方单位'], max:150 },
  { key:'department', title:'经办部门', aliases:['部门'], max:60 },
  { key:'signedDate', title:'签订日期', aliases:['签约日期'], date:true },
  { key:'amount', title:'合同金额', aliases:['金额'], currency:true },
  { key:'paymentTerms', title:'付款约定', aliases:['付款条件','付款方式'], max:2000 },
  { key:'description', title:'合同说明', aliases:['备注','说明','合同内容摘要'], max:3000 },
  { key:'contactName', title:'负责人姓名', aliases:['负责人','联系人'], contact:'name', max:60 },
  { key:'contactRole', title:'负责人职务', aliases:['职位','职务'], contact:'role', max:60 },
  { key:'contactPhone', title:'默认手机号码', aliases:['默认手机号','手机号码','手机号','联系人电话'], contact:'phone', max:60 }
];
const transferReminderHeaders = Array.from({length:3},(_,i) => ['日期','时刻','内容','状态'].map(part => '提醒'+(i+1)+part)).flat();
const transferLimit = { file:8*1024*1024, xml:13*1024*1024, rows:5000 };
let transferPending = null;
let transferOperation = 0;

function transferStatus(message, isError = false) {
  const status = $('#transferStatus');
  status.textContent = message;
  status.classList.toggle('transfer-problem', isError);
}
function closeTransfer(restore = false) {
  const panel = $('#contractTransferPanel');
  if (panel.hidden) return;
  panel.hidden = true;
  panel.parentElement.classList.remove('transfer-open');
  const toggle = $('#contractTransferToggle');
  toggle.setAttribute('aria-expanded','false');
  transferOperation++;
  if (restore) toggle.focus();
}
function openTransfer() {
  if (dirty || saving) {
    toast('请先保存或取消当前编辑');
    return;
  }
  closeReminderOverview();
  const panel = $('#contractTransferPanel');
  if (!panel.hidden) return closeTransfer(true);
  panel.hidden = false;
  panel.parentElement.classList.add('transfer-open');
  $('#contractTransferToggle').setAttribute('aria-expanded','true');
  $('#contractTransferTitle').focus();
}
function transferXmlText(value) {
  return String(value ?? '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&apos;');
}
function transferColumn(index) {
  let label='';
  for (let n=index+1;n>0;n=Math.floor((n-1)/26)) label=String.fromCharCode(65+(n-1)%26)+label;
  return label;
}
function transferCsvCell(value) {
  const text=String(value ?? '');
  const protectedText = /^[\s]*[=+\-@]/.test(text) || /^[\t\r]/.test(text) ? "'"+text : text;
  return '"'+protectedText.replaceAll('"','""')+'"';
}
function transferSaveFile(blob, filename) {
  const url=URL.createObjectURL(blob);
  const link=document.createElement('a');
  link.href=url;
  link.download=filename;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(()=>URL.revokeObjectURL(url),60000);
}
async function transferXlsx(rows) {
  const zip=new JSZip();
  zip.file('[Content_Types].xml','<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>');
  zip.file('_rels/.rels','<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>');
  zip.file('xl/workbook.xml','<?xml version="1.0" encoding="UTF-8"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="合同主数据" sheetId="1" r:id="rId1"/></sheets></workbook>');
  zip.file('xl/_rels/workbook.xml.rels','<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>');
  const sheetRows=rows.map((row,index)=>'<row r="'+(index+1)+'">'+row.map((value,column)=>
    '<c r="'+transferColumn(column)+(index+1)+'" t="inlineStr"><is><t xml:space="preserve">'+transferXmlText(value)+'</t></is></c>'
  ).join('')+'</row>').join('');
  zip.file('xl/worksheets/sheet1.xml','<?xml version="1.0" encoding="UTF-8"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols><col min="1" max="15" width="18" customWidth="1"/><col min="2" max="3" width="27" customWidth="1"/></cols><sheetData>'+sheetRows+'</sheetData></worksheet>');
  return zip.generateAsync({type:'blob',compression:'DEFLATE',mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
}
async function downloadTransferFile(template, type) {
  const withState = !template;
  const rows=[transferFields.map(field=>field.title).concat(withState ? ['合同状态'] : transferReminderHeaders)];
  if (!template) {
    const contracts=data.contracts;
    if (!contracts.length) {
      transferStatus('当前没有可导出的合同。',true);
      return;
    }
    for (const contract of contracts) {
      const values=transferFields.map(field=>field.contact ? contract.contact?.[field.contact] : contract[field.key]);
      values.push(contract.archived ? '已归档' : status(contract).name);
      rows.push(values);
    }
  }
  const name=template ? '合同导入模板' : '合同主数据_'+today();
  try {
    const blob=type==='xlsx' ? await transferXlsx(rows)
      : new Blob(['\uFEFF'+rows.map(row=>row.map(transferCsvCell).join(',')).join('\r\n')+'\r\n'],{type:'text/csv;charset=utf-8'});
    transferSaveFile(blob,name+'.'+type);
    transferStatus(template ? '模板已生成。请保留表头，填写后导入。' : '已生成 '+(rows.length-1)+' 份合同的导出文件。');
  } catch { transferStatus('无法生成文件，请重试。',true); }
}
function parseTransferCsv(bytes) {
  let text;
  if (bytes[0]===255 && bytes[1]===254) text=new TextDecoder('utf-16le').decode(bytes);
  else if (bytes[0]===254 && bytes[1]===255) text=new TextDecoder('utf-16be').decode(bytes);
  else {
    try { text=new TextDecoder('utf-8',{fatal:true}).decode(bytes); }
    catch { text=new TextDecoder('gb18030').decode(bytes); }
  }
  const rows=[];
  let cells=[], field='', quoted=false, endedQuote=false, recordLine=1, line=1;
  function endField() { cells.push(field); field=''; endedQuote=false; }
  function endRow() {
    endField();
    rows.push({ line:recordLine, cells });
    cells=[];
    if (rows.length>transferLimit.rows+1) throw Error('一次最多导入 '+transferLimit.rows+' 行。');
  }
  for (let i=0;i<text.length;i++) {
    const char=text[i];
    if (quoted) {
      if (char==='"') {
        if (text[i+1]==='"') { field+='"'; i++; }
        else { quoted=false; endedQuote=true; }
      } else {
        field+=char;
        if (char==='\n' || (char==='\r' && text[i+1]!=='\n')) line++;
      }
      continue;
    }
    if (char===',' ) { endField(); continue; }
    if (char==='\n' || char==='\r') {
      if (char==='\r' && text[i+1]==='\n') i++;
      endRow();
      recordLine=++line;
      continue;
    }
    if (endedQuote || (char==='"' && field)) throw Error('第 '+line+' 行的引号格式不正确。');
    if (char==='"') { quoted=true; continue; }
    field+=char;
  }
  if (quoted) throw Error('第 '+recordLine+' 行有未闭合的引号。');
  if (field || endedQuote || cells.length) endRow();
  return { rows, date1904:false };
}
function transferXml(xml) {
  if (/<!DOCTYPE|<!ENTITY/i.test(xml)) throw Error('不支持含外部声明的工作簿。');
  const parsed=new DOMParser().parseFromString(xml,'application/xml');
  if (parsed.getElementsByTagName('parsererror').length) throw Error('Excel 工作簿结构无法读取。');
  return parsed;
}
async function transferZipText(zip,path,required=true) {
  const entry=zip.file(path);
  if (!entry) {
    if (required) throw Error('Excel 缺少有效的工作表。');
    return '';
  }
  if (entry._data?.uncompressedSize>transferLimit.xml) throw Error('Excel 工作表过大，请拆分后导入。');
  return new Promise((resolve,reject)=>{
    const reader=entry.internalStream('uint8array');
    const decoder=new TextDecoder('utf-8');
    const parts=[];
    let size=0;
    reader.on('data', chunk=>{
      size+=chunk.length;
      if (size>transferLimit.xml) { reader.pause(); reject(Error('Excel 工作表过大，请拆分后导入。')); }
      else parts.push(decoder.decode(chunk,{stream:true}));
    }).on('error',reject).on('end',()=>{
      parts.push(decoder.decode()); resolve(parts.join(''));
    }).resume();
  });
}
const transferTags=(node,name)=>Array.from(node.getElementsByTagNameNS('*',name));
async function parseTransferXlsx(bytes) {
  const zip=await JSZip.loadAsync(bytes);
  if (Object.keys(zip.files).length>1000) throw Error('Excel 工作簿包含过多文件。');
  const workbook=transferXml(await transferZipText(zip,'xl/workbook.xml'));
  const date1904=['1','true'].includes(transferTags(workbook,'workbookPr')[0]?.getAttribute('date1904'));
  const first=transferTags(workbook,'sheet').find(sheet=>!['hidden','veryHidden'].includes(sheet.getAttribute('state')));
  if (!first) throw Error('Excel 没有可见工作表。');
  const related=transferXml(await transferZipText(zip,'xl/_rels/workbook.xml.rels'));
  const relationId = first.getAttribute('r:id') || Array.from(first.attributes).find(attribute=>attribute.localName==='id' && attribute.namespaceURI)?.value;
  const relations=transferTags(related,'Relationship');
  function componentPath(relation) {
    if (relation?.getAttribute('TargetMode')==='External') throw Error('不支持外部 Excel 工作表。');
    const target=relation?.getAttribute('Target') || '';
    if (!target || target.startsWith('//') || target.includes(':') || target.includes('\\') || target.split('/').includes('..')) throw Error('Excel 工作簿路径无效。');
    return target.startsWith('/') ? target.slice(1) : 'xl/'+target.replace(/^\.\//,'');
  }
  const sheetPath=componentPath(relations.find(node=>node.getAttribute('Id')===relationId && node.getAttribute('Type')?.endsWith('/worksheet')));
  const sharedRelation=relations.find(node=>node.getAttribute('Type')?.endsWith('/sharedStrings'));
  const sharedXml=await transferZipText(zip,sharedRelation ? componentPath(sharedRelation) : 'xl/sharedStrings.xml',false);
  const excelText=node=>transferTags(node,'t').filter(part=>part.parentElement?.localName!=='rPh').map(part=>part.textContent).join('');
  const shared=sharedXml ? transferTags(transferXml(sharedXml),'si').map(excelText) : [];
  const rows=transferTags(transferXml(await transferZipText(zip,sheetPath)),'row');
  if (rows.length>transferLimit.rows+1) throw Error('一次最多导入 '+transferLimit.rows+' 行。');
  return { date1904, rows:rows.map((row,index)=>{
    const cells=[];
    const formulas=new Set();
    let column=-1;
    for (const cell of transferTags(row,'c')) {
      const reference=(cell.getAttribute('r') || '').match(/^([A-Z]{1,3})\d+$/);
      column=reference ? [...reference[1]].reduce((count,char)=>count*26+char.charCodeAt(0)-64,0)-1 : column+1;
      if (column>=256) continue;
      const type=cell.getAttribute('t');
      const raw=transferTags(cell,'v')[0]?.textContent || '';
      if (transferTags(cell,'f').length || type==='e') formulas.add(column);
      cells[column]=type==='inlineStr' ? excelText(cell) : type==='s' ? shared[Number(raw)] || '' : raw;
    }
    return {line:Number(row.getAttribute('r')) || index+1,cells,formulas};
  }) };
}
function parseTransferDate(value, date1904) {
  if (!value) return '';
  if (/^\d{1,6}(?:\.\d+)?$/.test(value)) {
    const serial=Math.floor(Number(value));
    if (serial<1 || (!date1904 && serial===60)) return null;
    const base=Date.UTC(date1904 ? 1904 : 1899,date1904 ? 0 : 11,date1904 ? 1 : 31);
    const date=new Date(base+(serial-(!date1904 && serial>60?1:0))*ms);
    return date.getUTCFullYear()<=9999 ? date.toISOString().slice(0,10) : null;
  }
  const match=value.match(/^(\d{4})[-/年](\d{1,2})[-/月](\d{1,2})(?:日)?(?:T00:00:00(?:Z)?)?$/);
  if (!match) return null;
  const [,y,m,d]=match;
  const iso=y+'-'+m.padStart(2,'0')+'-'+d.padStart(2,'0');
  const date=new Date(iso+'T00:00:00Z');
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0,10)===iso && Number(y)>=1900 ? iso : null;
}
function parseTransferTime(value) {
  if (!value) return '09:00';
  if (/^([01]\d|2[0-3]):[0-5]\d$/.test(value)) return value;
  if (/^(?:0(?:\.\d+)?|\.\d+)$/.test(value)) {
    const n=Number(value), minutes=Math.round(n*1440);
    if (n>=0 && n<1 && minutes<1440) return String(Math.floor(minutes/60)).padStart(2,'0')+':'+String(minutes%60).padStart(2,'0');
  }
  return null;
}
function transferExistingNumbers() {
  return new Set(data.contracts.map(contract=>transferNumberKey(contract.number)).filter(Boolean));
}
function transferNumberKey(value) { return String(value ?? '').trim().normalize('NFKC').toUpperCase(); }
function prepareTransferRows(parsed) {
  const rows=parsed.rows.filter(row=>row.cells.some(value=>String(value ?? '').trim()) || row.formulas?.size);
  if (!rows.length) throw Error('文件没有表头，请使用导入模板。');
  const columns=new Map();
  const reminderColumns=new Map();
  const header=rows[0].cells;
  const clean=value=>String(value ?? '').replace(/^\uFEFF/,'').trim().toLowerCase();
  for (const [index,title] of header.entries()) {
    const name=clean(title);
    const column=transferFields.find(field=>[field.title,field.key,...(field.aliases || [])].map(clean).includes(name));
    if (!column) {
      const reminderHeader=transferReminderHeaders.find(title => clean(title)===name);
      if (reminderHeader) {
        if (reminderColumns.has(reminderHeader)) throw Error('表头有重复字段「'+reminderHeader+'」。');
        reminderColumns.set(reminderHeader,index);
      }
      continue;
    }
    if (columns.has(column.key)) throw Error('表头有重复字段「'+column.title+'」。');
    columns.set(column.key,index);
  }
  const missing=transferFields.filter(field=>field.required&&!columns.has(field.key)).map(field=>field.title);
  if (missing.length) throw Error('缺少必填列 '+missing.join('、')+'。');
  const numbers=transferExistingNumbers();
  const categories=new Set(Array.from(document.querySelectorAll('#contractForm [name="category"] option'),option=>option.value));
  return rows.slice(1).map(row=>{
    const record={ files:{},rules:[],history:[],contact:{} };
    const problems=[];
    for (const field of transferFields) {
      const index=columns.get(field.key);
      let value=index==null ? '' : String(row.cells[index] ?? '').trim();
      if (/^'[\s]*[=+\-@]/.test(value)) value=value.slice(1);
      if (index!=null && row.formulas?.has(index)) problems.push(field.title+'请填写实际值，不要使用公式');
      else if (field.required && !value) problems.push(field.title+'为空');
      if (field.max && value.length>field.max) problems.push(field.title+'过长');
      if (field.date && value) {
        value=parseTransferDate(value,parsed.date1904);
        if (value===null) problems.push(field.title+'格式无效');
      }
      if (field.currency && value) {
        value=value.replace(/^[￥¥]\s*/,'').replaceAll(',','');
        if (!/^\d+(?:\.\d{1,2})?$/.test(value) || !Number.isFinite(Number(value))) problems.push('合同金额格式无效');
      }
      if (field.contact) record.contact[field.contact]=value || '';
      else record[field.key]=value || '';
    }
    if (record.start && record.end && record.end<record.start) problems.push('结束日期早于开始日期');
    for (let i=1;i<=3;i++) {
      const keys=['日期','时刻','内容','状态'].map(part => '提醒'+i+part);
      const vals=keys.map(key => {
        const index=reminderColumns.get(key);
        if (index==null) return '';
        if (row.formulas?.has(index)) problems.push(key+'请填写实际值，不要使用公式');
        return String(row.cells[index] ?? '').trim();
      });
      if (!vals.some(Boolean)) continue;
      const [rawDate,rawTime,message,rawStatus]=vals;
      const date=parseTransferDate(rawDate,parsed.date1904);
      if (!date) problems.push('提醒'+i+'日期无效或未填写');
      const time=parseTransferTime(rawTime);
      if (!time) problems.push('提醒'+i+'时刻应为 HH:mm');
      if (!message || message.length>500) problems.push('提醒'+i+'内容为空或超过 500 字');
      if (rawStatus && !['已启用','启用','已暂停','暂停'].includes(rawStatus)) problems.push('提醒'+i+'状态请填写已启用或已暂停');
      if (!record.contact.phone || !validPhone(record.contact.phone)) problems.push('提醒'+i+'需要有效的默认手机号码');
      if (date && message && time) {
        record.rules.push({id:uid(),kind:'custom',days:0,date,time,message,enabled:!['已暂停','暂停'].includes(rawStatus),recipient:'default',phone:''});
      }
    }
    if (record.contact.phone && !validPhone(record.contact.phone)) problems.push('默认手机号码格式无效');
    else if (record.contact.phone) record.contact.phone=normalizedPhone(record.contact.phone);
    const key=transferNumberKey(record.number);
    if (numbers.has(key)) return { line:row.line,record,key,state:'duplicate',text:'合同编号已存在，跳过' };
    if (problems.length) return { line:row.line,record,key,state:'invalid',text:problems.join('；') };
    numbers.add(key);
    return { line:row.line,record,key,state:'valid',text:'可导入' };
  });
}
function renderTransferPreview(rows,name) {
  const validRows=rows.filter(item=>item.state==='valid');
  const duplicate=rows.filter(item=>item.state==='duplicate').length;
  const invalid=rows.length-validRows.length-duplicate;
  transferStatus(name+' · '+validRows.length+' 条可导入，'+duplicate+' 条重复，'+invalid+' 条需修正。');
  if (transferPending) {
    transferPending.selected=new Set(rows.map((row,index)=>row.state==='valid'?index:-1).filter(index=>index>=0));
  }
  const display=[...rows.filter(item=>item.state!=='valid'),...validRows].slice(0,30);
  if (!rows.length) {
    $('#transferPreview').innerHTML='<p>请先在表头下填写合同数据。</p>';
    updateTransferCommit();
    return;
  }
  const head='<div class="transfer-preview-shell"><table class="transfer-table"><thead><tr>'
    +'<th scope="col" class="transfer-pick"><input type="checkbox" id="transferPickAll" aria-label="全选可导入行"></th>'
    +'<th scope="col">行号</th><th scope="col">合同编号</th><th scope="col">名称</th><th scope="col">校验结果</th>'
    +'</tr></thead><tbody>';
  const body=display.map(item=>{
    const index=rows.indexOf(item);
    const ok=item.state==='valid';
    return '<tr><td class="transfer-pick"><input type="checkbox" class="transfer-pick-one" data-index="'+index+'"'
      +(ok?' checked':' disabled aria-disabled="true"')
      +'></td><td>'+item.line+'</td><td>'+esc(item.record.number || '—')+'</td><td>'+esc(item.record.name || '—')
      +'</td><td class="'+(item.state==='invalid'?'transfer-problem':'')+'">'+esc(item.text)+'</td></tr>';
  }).join('');
  const tail='</tbody></table></div>'
    +(rows.length>display.length?'<small>预览显示前 '+display.length+' 条，其余按相同规则处理。未显示的可导入行默认勾选。</small>':'');
  $('#transferPreview').innerHTML=head+body+tail;
  updateTransferCommit();
}

function updateTransferCommit() {
  const commit=$('#transferCommit');
  if (!transferPending) { commit.hidden=true; return; }
  const picked=transferPending.selected ? transferPending.selected.size : 0;
  commit.hidden=picked===0;
  commit.disabled=picked===0;
  commit.textContent='一键导入 '+picked+' 份合同';
  const all=$('#transferPickAll');
  if (all) {
    const boxes=[...$('#transferPreview').querySelectorAll('.transfer-pick-one:not(:disabled)')];
    const on=boxes.filter(box=>box.checked).length;
    all.checked=boxes.length>0 && on===boxes.length;
    all.indeterminate=on>0 && on<boxes.length;
    all.disabled=boxes.length===0;
  }
}

$('#transferPreview').addEventListener('change',event=>{
  const target=event.target;
  if (!transferPending || !target) return;
  if (target.id==='transferPickAll') {
    for (const box of $('#transferPreview').querySelectorAll('.transfer-pick-one:not(:disabled)')) {
      box.checked=target.checked;
      const index=Number(box.dataset.index);
      if (target.checked) transferPending.selected.add(index); else transferPending.selected.delete(index);
    }
  } else if (target.classList.contains('transfer-pick-one')) {
    const index=Number(target.dataset.index);
    if (target.checked) transferPending.selected.add(index); else transferPending.selected.delete(index);
  }
  updateTransferCommit();
});
async function previewTransferFile(file) {
  let request=++transferOperation;
  transferPending=null;
  $('#transferCommit').hidden=true;
  $('#transferPreview').replaceChildren();
  transferStatus('正在读取 '+file.name+'…');
  try {
    const format=file.name.split('.').at(-1).toLowerCase();
    if (!['csv','xlsx'].includes(format)) throw Error('请选择 .xlsx 或 .csv 文件。');
    if (file.size>transferLimit.file) throw Error('文件不能超过 8 MB，请拆分后导入。');
    const bytes=new Uint8Array(await file.arrayBuffer());
    const parsed=format==='csv' ? parseTransferCsv(bytes) : await parseTransferXlsx(bytes);
    if (request!==transferOperation) return;
    const rows=prepareTransferRows(parsed);
    const storage = localStorage.getItem(storeKey);
    if (storage !== JSON.stringify(data)) throw new Error('本机合同数据已有变动，请刷新页面后重新导入。');
    transferPending={ rows, storage };
    renderTransferPreview(rows,file.name);
  } catch (error) {
    if (request!==transferOperation) return;
    transferStatus(error instanceof Error ? error.message : '文件读取失败，请使用模板重试。',true);
  }
}
function commitTransfer() {
  if (!transferPending) return;
  let currentStorage;
  try { currentStorage=localStorage.getItem(storeKey); }
  catch { transferStatus('本机存储不可用，未导入任何合同。',true); return; }
  if (currentStorage!==transferPending.storage) {
    transferStatus('本机合同数据已有变动。请刷新页面、重新预览后再导入。',true);
    $('#transferCommit').hidden=true;
    transferPending=null;
    return;
  }
  const previous=data.contracts;
  const recorded=transferExistingNumbers();
  const selected=transferPending.selected || new Set();
  const added=[];
  transferPending.rows.forEach((item,index)=>{
    if (item.state!=='valid' || recorded.has(item.key) || !selected.has(index)) return;
    recorded.add(item.key);
    added.push({id:uid(),...item.record});
  });
  if (!added.length) { transferStatus('没有勾选可导入的合同。'); return; }
  data.contracts=[...previous,...added];
  if (!persist()) {
    data.contracts=previous;
    transferStatus('本机保存失败，未导入任何合同。',true);
    return;
  }
  const skipped=transferPending.rows.length-added.length;
  transferPending=null;
  $('#transferCommit').hidden=true;
  transferStatus('已导入 '+added.length+' 份合同，跳过 '+skipped+' 条。可以回到「我的合同」查找。');
  renderList();
}
$('#contractTransferToggle').addEventListener('click',openTransfer);
$('#transferClose').addEventListener('click',()=>closeTransfer(true));
$('#contractDetailToggle').addEventListener('click',()=>{
  if (dirty || saving) {
    toast('请先保存或取消当前编辑');
    return;
  }
  closeTransfer();
  closeReminderOverview();
  if (reader || form) {
    releaseReader();
    form = null;
    renderWorkspace();
  }
});
$('#transferTemplate').addEventListener('click',()=>void downloadTransferFile(true,'xlsx'));
$('#transferCsvTemplate').addEventListener('click',()=>void downloadTransferFile(true,'csv'));
$('#transferExcel').addEventListener('click',()=>void downloadTransferFile(false,'xlsx'));
$('#transferCsv').addEventListener('click',()=>void downloadTransferFile(false,'csv'));
$('#transferChoose').addEventListener('click',()=>{
  $('#transferFile').value='';
  $('#transferFile').click();
});
$('#transferFile').addEventListener('change',event=>{
  const file=event.target.files?.[0];
  if (file) void previewTransferFile(file);
});
$('#transferCommit').addEventListener('click',commitTransfer);
$('#contractTransferPanel').addEventListener('keydown',event=>{
  if (event.key==='Escape') closeTransfer(true);
});
new MutationObserver(()=>closeTransfer()).observe($('#workspace'),{childList:true});

let overviewReturnFocus = null;
let overviewPage = 1;
const overviewPageSize = 10;
function overviewRuleState(contract, rule) {
  if (!rule) return { key:'none',label:'未设置提醒' };
  const sent = ruleSendRecord(contract,rule);
  if (sent) return { key:'sent',failed:receiptStatus(sent) === 'failed',label:receiptLabels[receiptStatus(sent)] };
  const day = ruleDate(rule,contract);
  if (!rule.enabled) return reminderDue(rule,contract) ? { key:'closed',label:'已关闭' } : { key:'paused',label:'已暂停' };
  return day && day < today() ? { key:'upcoming',label:'待处理' } : { key:'upcoming',label:'待发送' };
}

function renderReminderOverview() {
  const query = $('#overviewSearch').value.trim().toLowerCase();
  const scope = $('#overviewScope').value;
  const contractStatus = $('#overviewContractStatus').value;
  const ruleStatus = $('#overviewRuleStatus').value;
  const rows = [];
  for (const contract of data.contracts) {
    if (scope === 'active' && contract.archived) continue;
    if (scope === 'archived' && !contract.archived) continue;
    const state = status(contract);
    if (contractStatus !== 'all' && state.kind !== contractStatus && !(contractStatus === 'active' && state.kind === 'soon')) continue;
    const rules = contract.rules || [];
    const states = rules.map(rule => overviewRuleState(contract,rule));
    if (ruleStatus === 'none' ? rules.length !== 0 : ruleStatus !== 'all' && !states.some(item => item.key === ruleStatus)) continue;
    const text = [contract.name,contract.number,contract.institution,contract.contact?.name,contract.contact?.phone,...rules.flatMap(rule => [rule.message,effectivePhone(rule,contract)])].join(' ').toLowerCase();
    if (query && !text.includes(query)) continue;
    const next = nextReminder(contract,today());
    rows.push({contract,state,rules,states,next});
  }
  rows.sort((a,b) => (a.next?.date || '9999').localeCompare(b.next?.date || '9999') || (a.next && b.next ? ruleTime(a.next.rule).localeCompare(ruleTime(b.next.rule)) : 0) || a.contract.name.localeCompare(b.contract.name,'zh-CN'));
  $('#overviewCount').textContent = '共 '+rows.length+' 份合同 · '+rows.reduce((sum,row) => sum + row.rules.length,0)+' 条提醒';
  const pageCount = Math.max(1, Math.ceil(rows.length / overviewPageSize));
  overviewPage = Math.min(Math.max(1, overviewPage), pageCount);
  const pageStart = (overviewPage - 1) * overviewPageSize;
  const visibleRows = rows.slice(pageStart, pageStart + overviewPageSize);
  const pagination = $('#overviewPagination');
  let pageButtons = '';
  const firstPage = Math.max(1, Math.min(overviewPage - 2, pageCount - 4));
  const lastPage = Math.min(pageCount, firstPage + 4);
  if (firstPage > 1) pageButtons += '<span class="page-ellipsis">…</span>';
  for (let page = firstPage; page <= lastPage; page++) {
    pageButtons += '<button type="button" data-overview-page="' + page + '" aria-label="第 ' + page + ' 页"' + (page === overviewPage ? ' aria-current="page"' : '') + '>' + page + '</button>';
  }
  if (lastPage < pageCount) pageButtons += '<span class="page-ellipsis">…</span>';
  pagination.innerHTML = '<span class="page-summary">共 ' + rows.length + ' 份合同 · 每页 10 份 · 第 ' + overviewPage + ' / ' + pageCount + ' 页</span>' +
    '<button type="button" data-overview-page="' + (overviewPage - 1) + '" aria-label="上一页"' + (overviewPage === 1 ? ' disabled' : '') + '>上一页</button>' +
    pageButtons +
    '<button type="button" data-overview-page="' + (overviewPage + 1) + '" aria-label="下一页"' + (overviewPage === pageCount ? ' disabled' : '') + '>下一页</button>';
  $('#overviewRows').innerHTML = visibleRows.length ? visibleRows.map(({contract,state,rules,states,next}) => {
    const timeText = state.label+' '+state.days+' 天';
    const counts = ['upcoming','sent','failed','paused','closed'].map(key => [key,states.filter(item => key === 'failed' ? item.failed : item.key === key && !item.failed).length]);
    const labels = {upcoming:'待发送',sent:'已发送',failed:'发送失败',paused:'已暂停',closed:'已关闭'};
    const summary = rules.length ? counts.filter(([,count]) => count).map(([key,count]) => labels[key]+' '+count).join(' · ') : '未设置提醒';
    return `<tr>
      <td class="overview-title">${esc(contract.name)}<span class="overview-sub">${esc(contract.institution || '机构未登记')}${contract.number ? ' · '+esc(contract.number) : ''}</span></td>
      <td class="${state.kind === 'overdue' ? 'overview-risk' : ''}">${esc(state.name)}${contract.archived ? '<span class="overview-sub">已归档</span>' : ''}</td>
      <td class="overview-time">${esc(contract.start)}<span class="overview-sub">至 ${esc(contract.end)}</span></td>
      <td class="${state.kind === 'overdue' ? 'overview-risk' : ''}">${esc(timeText)}</td>
      <td>${esc(contract.contact?.name || '未登记')}<span class="overview-sub">${esc(contract.contact?.phone || '未设置号码')}</span></td>
      <td><strong>${rules.length} 条提醒</strong><span class="overview-sub">${esc(summary)}</span></td>
      <td class="overview-time">${next ? esc(next.date+' '+ruleTime(next.rule)) : '—'}<span class="overview-sub">${next ? '待发送' : '暂无待发提醒'}</span></td>
      <td><div class="overview-actions"><button type="button" class="text-button" data-overview-details="${esc(contract.id)}">提醒详情</button><button type="button" class="text-button" data-overview-contract="${esc(contract.id)}">打开合同</button></div></td>
    </tr>`;
  }).join('') : '<tr><td colspan="8" class="overview-empty">没有符合条件的合同。</td></tr>';
}

function closeReminderOverview(restoreFocus = false) {
  const panel = $('#reminderOverviewPanel');
  if (panel.hidden) return;
  panel.hidden = true;
  panel.parentElement.classList.remove('overview-open');
  $('#reminderOverviewToggle').setAttribute('aria-expanded','false');
  if (restoreFocus) overviewReturnFocus?.focus({preventScroll:true});
}

const overviewReminderDialog = $('#overviewReminderDialog');
function openOverviewReminderDetails(id) {
  const contract = data.contracts.find(item => item.id === id);
  if (!contract) return;
  const rules = (contract.rules || []).slice().sort((a,b) => (ruleDate(a,contract) || '9999').localeCompare(ruleDate(b,contract) || '9999') || ruleTime(a).localeCompare(ruleTime(b)));
  const entries = rules.map(rule => {
    const date = ruleDate(rule,contract);
    const state = overviewRuleState(contract,rule);
    const stage = rule.kind === 'custom' ? '指定日期' : (kinds[rule.kind] || '相对日期')+' '+rule.days+' 天';
    const phone = effectivePhone(rule,contract);
    return `<article class="overview-reminder ${state.key === 'closed' ? 'is-closed' : ''}">
      <div class="overview-reminder-head"><strong>${esc(date ? date+' '+ruleTime(rule) : '未设置日期')}</strong><span>${esc(state.label)}</span></div>
      <small>${esc(stage)} · ${esc(phone || '号码未设置')}${rule.recipient === 'default' ? ' · 默认号码' : ''}</small>
      <p>${esc(rule.message || '—')}</p>
      <button type="button" class="text-button" data-overview-open-contract="${esc(contract.id)}" data-overview-open-rule="${esc(rule.id)}">前往查看或编辑</button>
    </article>`;
  }).join('');
  overviewReminderDialog.innerHTML = `<div class="sms-dialog-head"><div><h2 id="overviewReminderDialogTitle">提醒详情</h2><p>${esc(contract.name)} · ${rules.length} 条提醒安排</p></div><button type="button" class="icon-button" data-overview-close aria-label="关闭提醒详情">×</button></div>
    <div class="overview-dialog-body">${entries || '<p class="panel-empty">尚未设置提醒。</p>'}${rules.length ? '<p class="notice">这里显示当前提醒设置；实际发送内容和即时发送记录请在合同的“已发送”中查看。</p>' : ''}<button type="button" class="button secondary" data-overview-open-contract="${esc(contract.id)}">前往合同</button></div>`;
  overviewReminderDialog.showModal();
}

overviewReminderDialog.addEventListener('click',event => {
  const close = event.target.closest('[data-overview-close]');
  if (close) return overviewReminderDialog.close();
  const button = event.target.closest('[data-overview-open-contract]');
  if (!button) return;
  const contract = data.contracts.find(item => item.id === button.dataset.overviewOpenContract);
  if (!contract) return;
  overviewReminderDialog.close();
  closeReminderOverview();
  setLibraryView(contract.archived ? 'archived' : 'active');
  filter = 'all'; query = ''; $('#search').value = '';
  openContract(contract.id);
  if (button.dataset.overviewOpenRule) locateRule(button.dataset.overviewOpenRule);
});

function openReminderOverview() {
  if (dirty || saving) {
    toast('请先保存或取消当前编辑');
    return;
  }
  if (!$('#reminderOverviewPanel').hidden) {
    closeReminderOverview(true);
    return;
  }
  closeTransfer();
  overviewReturnFocus = $('#reminderOverviewToggle');
  $('#reminderOverviewPanel').hidden = false;
  $('#reminderOverviewPanel').parentElement.classList.add('overview-open');
  overviewReturnFocus.setAttribute('aria-expanded','true');
  renderReminderOverview();
  $('#reminderOverviewTitle').focus();
}

$('#reminderOverviewToggle').addEventListener('click',openReminderOverview);
$('#reminderOverviewClose').addEventListener('click',() => closeReminderOverview(true));
$('#overviewClear').addEventListener('click',() => {
  $('#overviewSearch').value = '';
  $('#overviewScope').value = 'all';
  $('#overviewContractStatus').value = 'all';
  $('#overviewRuleStatus').value = 'all';
  overviewPage = 1;
  renderReminderOverview();
});
['overviewSearch','overviewScope','overviewContractStatus','overviewRuleStatus'].forEach(id => {
  const input = document.getElementById(id);
  input.addEventListener(id === 'overviewSearch' ? 'input' : 'change',() => { overviewPage = 1; renderReminderOverview(); });
});
$('#reminderOverviewPanel').addEventListener('click',event => {
  const detailsButton = event.target.closest('[data-overview-details]');
  if (detailsButton) return openOverviewReminderDetails(detailsButton.dataset.overviewDetails);
  const pageButton = event.target.closest('[data-overview-page]');
  if (pageButton && !pageButton.disabled) {
    overviewPage = Number(pageButton.dataset.overviewPage);
    renderReminderOverview();
    $('#overviewPagination [aria-current="page"]')?.focus();
    return;
  }
  const button = event.target.closest('[data-overview-contract]');
  if (!button) return;
  const contract = data.contracts.find(item => item.id === button.dataset.overviewContract);
  if (!contract) return;
  closeReminderOverview();
  setLibraryView(contract.archived ? 'archived' : 'active');
  filter = 'all';
  query = '';
  $('#search').value = '';
  openContract(contract.id);
  if (button.dataset.overviewRule) locateRule(button.dataset.overviewRule);
});
$('#reminderOverviewPanel').addEventListener('keydown',event => {
  if (event.key === 'Escape') closeReminderOverview(true);
});
new MutationObserver(() => closeReminderOverview()).observe($('#workspace'),{childList:true});



function reconcileDueReminders() {
  if (dirty || saving) return 0;
  let stored;
  try { stored = localStorage.getItem(storeKey); }
  catch { return 0; }
  // Avoid overwriting edits made in another tab while this page was open.
  if (stored !== JSON.stringify(data)) return 0;
  const day = today();
  const changed = [];
  for (const contract of data.contracts) {
    for (const rule of contract.rules || []) {
      const planned = ruleDate(rule,contract);
      if (!rule.enabled || !planned || !reminderDue(rule,contract) || ruleSendRecord(contract,rule)) continue;
      const phone = effectivePhone(rule,contract);
      const canSend = validPhone(phone);
      const previous = contract.history;
      const record = {
        id:uid(), batchId:'B-'+uid(), ruleId:rule.id, plannedDate:planned,
        time:new Date().toISOString(), plannedTime:ruleTime(rule), phone, message:rule.message || '', replies:[],
        deliveryStatus:canSend ? 'sent' : 'failed',
        failureReason:canSend ? '' : '接收号码缺失或无效',
        automaticSimulation:true
      };
      contract.history = [record,...(previous || [])];
      changed.push({ contract, previous });
    }
  }
  if (!changed.length) return 0;
  if (!persist()) {
    for (const item of changed.reverse()) item.contract.history = item.previous;
    return 0;
  }
  return changed.length;
}

function refreshDueReminders() {
  if (historyDialog.open || receiptImportDialog.open || dashboardDialog.open || reader || form || !$('#contractTransferPanel').hidden || !$('#reminderOverviewPanel').hidden) return;
  if (!reconcileDueReminders()) return;
  renderList();
  withWorkspacePosition();
  if (!$('#reminderOverviewPanel').hidden) renderReminderOverview();
}

document.addEventListener('visibilitychange',() => {
  if (!document.hidden) refreshDueReminders();
});
setInterval(refreshDueReminders,60000);

persist();reconcileDueReminders();renderList();renderWorkspace();revealTimelineToday();})();
