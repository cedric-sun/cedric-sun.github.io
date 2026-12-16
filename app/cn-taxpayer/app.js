const form = document.querySelector('#calculator');
const error = document.querySelector('#input-error');
const charts = document.querySelector('#charts');
const get = (id) => document.getElementById(id);
const read = (id) => get(id).valueAsNumber;
const fallback = (id, value) => get(id).value === '' ? value : read(id);
const money = new Intl.NumberFormat('zh-CN', { style: 'currency', currency: 'CNY' });
const amount = (value) => money.format(value / 100);
const svg = 'http://www.w3.org/2000/svg';
const taxDetails = get('tax-details');
const explanation = get('withholding-explanation').cloneNode(true);
explanation.removeAttribute('id');
get('tax-explanation').append(explanation);

const exampleRates = {
  pension: [8, 16], medical: [2, 8], unemployment: [0.5, 0.5],
  injury: [0, 0.2], maternity: [0, 0.8], fund: [7, 7],
  supplement: [0, 0], annuity: [0, 0],
};

get('bonus-month').replaceChildren(...Array.from({ length: 12 }, (_, i) =>
  new Option(`${i + 1} 月`, i + 1, i === 11, i === 11)));
get('rates').innerHTML = contributionItems.map(([id, name]) => {
  const [personal, company] = exampleRates[id];
  return `<tr><th scope="row">${name}</th>
    <td>${id === 'injury' || id === 'maternity' ? '个人不缴' : rateInput(id, name, 'personal', '个人', personal)}</td>
    <td>${rateInput(id, name, 'company', '单位', company)}</td></tr>`;
}).join('');

function rateInput(id, name, side, label, value) {
  return `<input id="${id}-${side}" aria-label="${name}${label}费率" type="number" min="0" max="100" step="0.01" value="${value}" required>`;
}

function chart(result, bonusGross) {
  const rows = result.contributions.map(({ id, personal, company }, itemIndex) => {
    const [, name, target] = contributionItems[itemIndex];
    return { name, target, personal, company, tag: id === 'fund' || id === 'supplement'
      ? '公积金' : id === 'annuity' ? '年金' : '社保' };
  });
  rows.push(
    { name: '个人所得税', target: '国库', personal: result.tax, tag: '税收', className: 'treasury',
      bonusTarget: 'tax', bonus: result.bonusTax },
    { name: '扣款后结余', target: '个人银行账户', personal: result.net, tag: '现金', className: 'bank',
      bonusTarget: 'net', bonus: bonusGross - result.bonusTax },
  );
  const cards = rows.map(({ name, target, personal, company, tag, className = '', bonusTarget, bonus }, i) => {
    const gridRow = i + 2;
    const hasPersonalPath = name !== '工伤保险' && name !== '生育保险';
    const total = company === undefined ? personal : personal + company;
    return `<div class="card middle" style="grid-row:${gridRow}" ${hasPersonalPath ? 'data-path' : ''}
        data-personal="${personal}" ${bonusTarget ? `data-bonus-target="${bonusTarget}" data-bonus="${bonus}"` : ''}>
        <h4>${name}</h4><strong>${hasPersonalPath ? amount(personal) : '个人不缴'}</strong>
        <p>${bonusTarget ? '每月平均' : '每月'} ${amount(Math.round(personal / 12))}</p>
        ${bonusTarget === 'tax' ? '<button type="button" id="show-tax-details" aria-haspopup="dialog">详情</button>' : ''}
      </div>
      <div class="card destination ${className}" style="grid-row:${gridRow}">
        <span class="tag">${tag}</span><h4>${target}</h4>
        <p>全年合计 <strong>${amount(total)}</strong></p>
        <p>月均合计 <strong>${amount(Math.round(total / 12))}</strong></p>
      </div>
      ${company === undefined ? '' : `<div class="card company" style="grid-row:${gridRow}" data-company="${company}">
        <h4>单位缴费</h4><strong>${amount(company)}</strong>
        <p>每月 ${amount(Math.round(company / 12))}</p>
      </div>`}`;
  }).join('');
  return `<article class="chart">
    <div class="chart-head"><h3 id="chart-annual">全年合计</h3>
      <p>单位另缴合计 <strong>${amount(result.company)}</strong></p>
    </div>
    <div class="flow-scroll" tabindex="0" role="region" aria-labelledby="chart-annual">
      <div class="flow">
        <svg class="connections" aria-hidden="true"><defs>
          <marker id="arrow-annual" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto" markerUnits="userSpaceOnUse">
            <path d="M 0 0 L 6 3.5 L 0 7" fill="none" stroke="#70948a" stroke-width="1.3"/>
          </marker>
          <marker id="arrow-bonus" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto" markerUnits="userSpaceOnUse">
            <path d="M 0 0 L 6 3.5 L 0 7" fill="none" stroke="#94652a" stroke-width="1.3"/>
          </marker></defs><g class="lines"></g>
        </svg>
        <h4 class="column-label"><span>01</span> 收入来源</h4>
        <h4 class="column-label"><span>02</span> 扣款与结余</h4>
        <h4 class="column-label"><span>03</span> 最终去向</h4>
        <h4 class="column-label"><span>04</span> 单位另缴</h4>
        <div class="card source wage-source"><h4>全年工资</h4><strong>${amount(result.gross - bonusGross)}</strong></div>
        <div class="card source bonus-source" style="grid-row:${rows.length + 2}">
          <h4>全年奖金</h4><strong>${amount(bonusGross)}</strong><p>仅流向个税与结余</p>
        </div>
        ${cards}
      </div>
    </div>
  </article>`;
}

function draw(flow) {
  const frame = flow.getBoundingClientRect();
  const point = (element, edge) => {
    const box = element.getBoundingClientRect();
    return [box[edge] - frame.left, (box.top + box.bottom) / 2 - frame.top];
  };
  const segments = [];
  const labels = [];
  const label = (left, right, y, cents, bonus = false) => {
    const element = document.createElementNS(svg, 'text');
    element.setAttribute('x', (left + right) / 2);
    element.setAttribute('y', y - 4);
    element.classList.add('flow-amount');
    if (bonus) element.classList.add('bonus-amount');
    element.textContent = amount(cents);
    labels.push(element);
  };
  const path = (d, arrow = false, bonus = false) => {
    const element = document.createElementNS(svg, 'path');
    element.setAttribute('d', d);
    if (bonus) element.classList.add('bonus-line');
    if (arrow) element.setAttribute('marker-end', bonus ? 'url(#arrow-bonus)' : 'url(#arrow-annual)');
    segments.push(element);
  };
  const [sourceX, wageY] = point(flow.querySelector('.wage-source'), 'right');
  const [, bonusY] = point(flow.querySelector('.bonus-source'), 'right');
  const middle = [...flow.querySelectorAll('.middle')];
  const destinations = [...flow.querySelectorAll('.destination')];
  const companies = [...flow.querySelectorAll('.company')];
  const [midX] = point(middle[0], 'left');
  const trunk = sourceX + 10;
  const bonusTrunk = sourceX + 24;
  const heights = [wageY];
  const bonusHeights = [];
  path(`M ${sourceX} ${wageY} H ${trunk}`);
  middle.forEach((node, i) => {
    const [x, y] = point(node, 'right');
    const [end] = point(destinations[i], 'left');
    const personal = Number(node.dataset.personal);
    if (node.hasAttribute('data-path')) {
      const wageEntry = node.dataset.bonusTarget ? y - 10 : y;
      heights.push(wageEntry);
      path(`M ${trunk} ${wageEntry} H ${midX - 2}`, true);
      path(`M ${x} ${y} H ${end - 2}`, true);
      if (node.dataset.bonusTarget) {
        const bonus = Number(node.dataset.bonus);
        bonusHeights.push(y + 10);
        path(`M ${bonusTrunk} ${y + 10} H ${midX - 2}`, true, true);
        label(bonusTrunk + 4, midX - 4, wageEntry, personal - bonus);
        label(bonusTrunk + 4, midX - 4, y + 10, bonus, true);
      }
    }
    if (companies[i]) {
      const [companyX] = point(companies[i], 'left');
      const [endRight] = point(destinations[i], 'right');
      path(`M ${companyX} ${y} H ${endRight + 2}`, true);
      if (node.hasAttribute('data-path')) {
        label(x, end, y, personal);
        label(endRight, companyX, y, Number(companies[i].dataset.company));
      }
    }
  });
  path(`M ${trunk} ${Math.min(...heights)} V ${Math.max(...heights)}`);
  const netWageEntry = Math.max(...heights);
  // 在与工资结余线交叉处留空，避免看起来像两条线路在此汇合。
  path(`M ${sourceX} ${bonusY} H ${bonusTrunk} V ${netWageEntry + 4}
    M ${bonusTrunk} ${netWageEntry - 4} V ${Math.min(...bonusHeights)}`, false, true);
  flow.querySelector('.lines').replaceChildren(...segments, ...labels);
}

const observer = new ResizeObserver((entries) => {
  for (const { target } of entries) draw(target);
});

function render() {
  const wage = read('wage');
  const bonus = read('bonus');
  const bonusMonth = Number(get('bonus-month').value);
  const separate = get('bonus-mode').value === 'separate';
  const bases = {
    social: fallback('social-base', wage),
    fund: fallback('fund-base', wage),
    annuity: fallback('annuity-base', wage),
  };
  const rates = Object.fromEntries(contributionItems.map(([id]) => [id, {
    personal: get(`${id}-personal`) ? read(`${id}-personal`) : 0, company: read(`${id}-company`),
  }]));
  const invalid = form.querySelector('input:invalid');
  const result = invalid ? null : calculateIncome({
    wage, bonus, bonusMonth, separate, bases, rates, deductions: read('deductions'),
    fundTaxBase: fallback('fund-tax-base', bases.fund),
    annuityTaxBase: fallback('annuity-tax-base', bases.annuity),
  });
  const message = invalid
    ? `请检查「${invalid.getAttribute('aria-label') ?? invalid.labels[0].textContent.trim()}」：请输入范围内的数字，最多保留两位小数。`
    : result.months[0].personal > result.months[0].gross
      ? '个人缴费超过当月工资，请检查缴费基数和费率。'
      : '';
  error.textContent = message;
  error.hidden = !message;
  for (const output of document.querySelectorAll('[data-value]')) {
    output.textContent = message ? '—' : amount(result.annual[output.dataset.value]);
  }
  observer.disconnect();
  if (message) {
    get('period-note').textContent = '输入有效后显示资金流向。';
    charts.replaceChildren();
    return;
  }
  const { annual, months, bonus: bonusResult } = result;
  const refund = annual.withheld - annual.tax;
  get('period-note').textContent = `年度图按汇算后的税额显示。${refund ? `本例全年预扣 ${amount(annual.withheld)}，预计汇算退税 ${amount(refund)}。` : ''}`;
  charts.innerHTML = chart(annual, bonusResult.gross);
  get('tax-months').innerHTML = months.map(({ tax }, i) => {
    const bonusTax = i + 1 === bonusMonth ? bonusResult.tax : 0;
    return `<tr><th scope="row">${i + 1} 月</th><td>${amount(tax)}</td>
      <td>${amount(bonusTax)}</td><td>${amount(tax + bonusTax)}</td></tr>`;
  }).join('');
  get('show-tax-details').addEventListener('click', () => taxDetails.showModal());
  observer.observe(charts.querySelector('.flow'));
}

form.addEventListener('submit', (event) => event.preventDefault());
form.addEventListener('input', render);
form.addEventListener('reset', () => requestAnimationFrame(render));
render();
