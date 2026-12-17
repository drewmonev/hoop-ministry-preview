(function () {
  const Real = Date, opened = Real.now(), d = new Real();
  d.setDate(d.getDate() + ((5 - d.getDay() + 7) % 7)); d.setHours(18, 45, 0, 0);
  const now = () => d.getTime() + Math.min(Real.now() - opened, 14 * 60000);
  window.HM_REAL_DATE = Real; window.HM_FRIDAY = d.getTime();
  window.Date = new Proxy(Real, { construct: (T, a) => (a.length ? new T(...a) : new T(now())), get: (T, p) => (p === "now" ? now : T[p]), apply: () => new Real(now()).toString() });
})();
