/* Vista: Piezas compartidas por las vistas */
import { round2 } from '../utils.js';
import { ico } from '../icons.js';
import { state } from '../state.js';

export const stat = (icon, tone, label, value, sub, money) =>
  `<article class="stat"><span class="stat-ic ${tone}">${ico(icon, 21)}</span><div><p class="lbl">${label}</p><p class="val${money ? ' money' : ''}">${value}</p>${sub ? `<p class="sub">${sub}</p>` : ''}</div></article>`;
export const sumInv = paid => round2(state.invoices.filter(i => paid === undefined || i.paid === paid).reduce((a, i) => a + Number(i.totalAmount), 0));
