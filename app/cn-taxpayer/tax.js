const annualBrackets = [
  [36_000, 3, 0],
  [144_000, 10, 2_520],
  [300_000, 20, 16_920],
  [420_000, 25, 31_920],
  [660_000, 30, 52_920],
  [960_000, 35, 85_920],
  [Infinity, 45, 181_920],
];

const bonusBrackets = [
  [36_000, 3, 0],
  [144_000, 10, 210],
  [300_000, 20, 1_410],
  [420_000, 25, 2_660],
  [660_000, 30, 4_410],
  [960_000, 35, 7_160],
  [Infinity, 45, 15_160],
];

function bracketTax(cents, brackets) {
  const [, rate, deduction] = brackets.find(([limit]) => cents <= limit * 100);
  return Math.round(cents * rate / 100) - deduction * 100;
}

const contributionItems = [
  ['pension', '养老保险', '养老保险个人账户 / 统筹基金', 'social'],
  ['medical', '医疗保险', '职工医保账户 / 基金', 'social'],
  ['unemployment', '失业保险', '失业保险基金', 'social'],
  ['injury', '工伤保险', '工伤保险基金', 'social'],
  ['maternity', '生育保险', '生育保险基金', 'social'],
  ['fund', '住房公积金', '个人住房公积金账户', 'fund'],
  ['supplement', '补充公积金', '补充公积金账户', 'fund'],
  ['annuity', '职业/企业年金', '职业/企业年金个人账户', 'annuity'],
];

const cents = (yuan) => Math.round(yuan * 100);
const contribution = (base, rate) => Math.round(cents(base) * Math.round(rate * 100) / 10_000);
const sum = (values) => values.reduce((total, value) => total + value, 0);

function calculateIncome({ wage, bonus, bonusMonth, separate, bases, fundTaxBase,
  annuityTaxBase, rates, deductions }) {
  const contributions = contributionItems.map(([id, , , base]) => ({
    id,
    personal: contribution(bases[base], rates[id].personal),
    company: contribution(bases[base], rates[id].company),
  }));
  const [pension, medical, unemployment, , , fund, supplement, annuity] = contributions;
  const personal = sum(contributions.map((item) => item.personal));
  const fundCap = contribution(fundTaxBase, 12);
  const allowedFund = Math.min(fundCap, fund.personal + supplement.personal);
  const taxableCompanyFund = Math.max(0, fund.company + supplement.company - fundCap);
  const allowedAnnuity = Math.min(annuity.personal, contribution(annuityTaxBase, 4));
  const monthlyTaxable = cents(wage) + taxableCompanyFund - cents(5_000)
    - pension.personal - medical.personal - unemployment.personal - allowedFund - allowedAnnuity;
  const annualDeductions = cents(deductions);
  const bonusGross = cents(bonus);
  const monthlyGross = cents(wage);
  let prepaid = 0;
  let bonusTax = 0;
  let taxable = 0;

  const months = Array.from({ length: 12 }, (_, index) => {
    const month = index + 1;
    taxable += monthlyTaxable - (Math.round(annualDeductions * month / 12)
      - Math.round(annualDeductions * index / 12));
    const tax = Math.max(0, bracketTax(Math.max(0, taxable), annualBrackets) - prepaid);
    prepaid += tax;
    if (month === bonusMonth) {
      if (separate) {
        bonusTax = bracketTax(bonusGross, bonusBrackets);
      } else {
        // 先归属当月工资预扣，再把发放奖金导致的新增预扣归属奖金。
        taxable += bonusGross;
        bonusTax = Math.max(0, bracketTax(Math.max(0, taxable), annualBrackets) - prepaid);
        prepaid += bonusTax;
      }
    }
    return { gross: monthlyGross, personal, contributions, tax, net: monthlyGross - personal - tax };
  });
  const company = sum(contributions.map((item) => item.company));
  const gross = monthlyGross * 12 + bonusGross;
  const withheld = sum(months.map((month) => month.tax)) + bonusTax;
  const tax = bracketTax(Math.max(0, taxable), annualBrackets) + (separate ? bonusTax : 0);
  const annualBonusTax = separate ? bonusTax
    : tax - bracketTax(Math.max(0, taxable - bonusGross), annualBrackets);
  const net = gross - personal * 12 - tax;

  return {
    annual: {
      gross, personal: personal * 12, company: company * 12, tax, net, withheld, bonusTax: annualBonusTax,
      contributions: contributions.map(({ id, personal, company }) => ({
        id, personal: personal * 12, company: company * 12,
      })),
    },
    months,
    bonus: { gross: bonusGross, personal: 0, contributions: [], tax: bonusTax, net: bonusGross - bonusTax },
  };
}

if (typeof module !== 'undefined') module.exports = { calculateIncome };
