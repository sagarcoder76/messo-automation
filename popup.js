// Profit calculator for the extension popup. Pure arithmetic, no network.
(function () {
  "use strict";
  const ids = ["price", "cost", "pack", "ship", "fee", "ad", "ret", "retloss"];
  const num = (id) => {
    const v = parseFloat(document.getElementById(id).value);
    return isNaN(v) ? 0 : v;
  };
  const inr = (n) => "₹" + (Math.round(n * 100) / 100).toLocaleString("en-IN");

  function calc() {
    const price = num("price");
    const fee = price * (num("fee") / 100);
    const returnLoss = num("ret") / 100 * num("retloss");
    const profit = price - fee - num("cost") - num("pack") - num("ship") - num("ad") - returnLoss;
    const margin = price ? (profit / price) * 100 : 0;
    const out = document.getElementById("out");
    out.className = "res" + (profit < 0 ? " neg" : "");
    out.innerHTML =
      `<div class="big">${inr(profit)} per order</div>` +
      `<div>Margin: ${margin.toFixed(1)}%</div>` +
      `<div>Fee: ${inr(fee)} · Return loss (avg): ${inr(returnLoss)}</div>`;
  }

  ids.forEach((id) => document.getElementById(id).addEventListener("input", calc));
  calc();
})();
