/* @ds-bundle: {"format":4,"namespace":"PetCommerce","components":[{"name":"Button"},{"name":"Chip"},{"name":"StatusBadge"},{"name":"BookingCard"},{"name":"TimeSlotPicker"},{"name":"PetPassportCard"},{"name":"ProductTile"},{"name":"BottomTabBar"}]} */
(function () {
  'use strict';
  function h() { return window.React.createElement.apply(null, arguments); }
  function cx() { return Array.prototype.filter.call(arguments, Boolean).join(' '); }
  function rupiah(n) {
    if (typeof n === 'string') return n;
    return 'Rp ' + String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  }
  function assign(t) { for (var i = 1; i < arguments.length; i++) { var s = arguments[i]; if (s) for (var k in s) if (Object.prototype.hasOwnProperty.call(s, k)) t[k] = s[k]; } return t; }
  function omit(o, keys) { var r = {}; for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k) && keys.indexOf(k) < 0) r[k] = o[k]; return r; }

  /* ---------- Button ---------- */
  function Button(props) {
    var variant = props.variant || 'primary';
    var size = props.size || 'md';
    var rest = omit(props, ['variant', 'size', 'block', 'className', 'children', 'type']);
    return h('button', assign({ type: props.type || 'button' }, rest, {
      className: cx('pc-btn', 'pc-btn-' + variant, 'pc-btn-' + size, props.block && 'pc-btn-block', props.className)
    }), props.children);
  }

  /* ---------- Chip ---------- */
  function Chip(props) {
    var rest = omit(props, ['selected', 'className', 'children']);
    return h('button', assign({ type: 'button', 'aria-pressed': !!props.selected }, rest, {
      className: cx('pc-chip', props.selected && 'pc-chip-selected', props.className)
    }), props.children);
  }

  /* ---------- StatusBadge ---------- */
  function StatusBadge(props) {
    var tone = props.tone || 'neutral';
    return h('span', { className: cx('pc-badge', 'pc-badge-' + tone, props.className) }, props.children);
  }

  /* ---------- BookingCard ---------- */
  var BOOKING_STATUS = {
    unpaid: { tone: 'warning', label: 'Menunggu pembayaran' },
    checkin: { tone: 'neutral', label: 'Check-in' },
    inprogress: { tone: 'progress', label: 'Sedang dirawat' },
    ready: { tone: 'success', label: 'Siap dijemput' },
    done: { tone: 'neutral', label: 'Selesai' }
  };
  function BookingCard(props) {
    var st = BOOKING_STATUS[props.status] || BOOKING_STATUS.checkin;
    return h('article', { className: cx('pc-card', 'pc-booking', props.className) },
      h('div', { className: 'pc-booking-top' },
        h('div', null,
          h('div', { className: 'pc-caption pc-muted' }, props.service),
          h('div', { className: 'pc-heading' }, props.partner)
        ),
        h(StatusBadge, { tone: st.tone }, st.label)
      ),
      h('div', { className: 'pc-booking-meta' },
        h('div', null, h('span', { className: 'pc-caption pc-muted' }, 'Anabul'), h('div', { className: 'pc-body-strong' }, props.pet)),
        h('div', null, h('span', { className: 'pc-caption pc-muted' }, 'Jadwal'), h('div', { className: 'pc-body-strong' }, props.date + ', ' + props.time)),
        props.price != null ? h('div', null, h('span', { className: 'pc-caption pc-muted' }, 'Total'), h('div', { className: 'pc-body-strong' }, rupiah(props.price))) : null
      ),
      props.action ? h('div', { className: 'pc-booking-action' }, props.action) : null
    );
  }

  /* ---------- TimeSlotPicker ---------- */
  function TimeSlotPicker(props) {
    var React = window.React;
    var controlled = props.value !== undefined;
    var st = React.useState(props.defaultValue || null);
    var value = controlled ? props.value : st[0];
    function pick(t) { if (!controlled) st[1](t); if (props.onChange) props.onChange(t); }
    return h('div', { className: cx('pc-slots', props.className), role: 'radiogroup', 'aria-label': props.label || 'Pilih jam' },
      props.label ? h('div', { className: 'pc-heading pc-slots-label' }, props.label) : null,
      h('div', { className: 'pc-slots-grid' },
        (props.slots || []).map(function (s) {
          var sel = value === s.time;
          return h('button', {
            key: s.time, type: 'button', role: 'radio', 'aria-checked': sel, disabled: !s.available,
            className: cx('pc-slot', sel && 'pc-slot-selected'),
            onClick: function () { pick(s.time); }
          }, s.time);
        })
      )
    );
  }

  /* ---------- PetPassportCard ---------- */
  var VAX = { valid: 'success', due: 'warning', expired: 'danger' };
  var VAX_LABEL = { valid: 'Aktif', due: 'Segera', expired: 'Kedaluwarsa' };
  function PetPassportCard(props) {
    var vaccines = props.vaccines || [];
    var eligible = vaccines.length > 0 && vaccines.every(function (v) { return v.status !== 'expired'; });
    return h('article', { className: cx('pc-card', 'pc-passport', props.className) },
      h('div', { className: 'pc-passport-head' },
        h('div', { className: 'pc-avatar', 'aria-hidden': true }, (props.name || '?').charAt(0)),
        h('div', { className: 'pc-passport-id' },
          h('div', { className: 'pc-heading' }, props.name),
          h('div', { className: 'pc-caption pc-muted' }, [props.species, props.breed, props.weight].filter(Boolean).join(', '))
        ),
        h(StatusBadge, { tone: eligible ? 'success' : 'danger' }, eligible ? 'Layak boarding' : 'Belum layak')
      ),
      h('ul', { className: 'pc-vax' },
        vaccines.map(function (v) {
          return h('li', { key: v.name, className: 'pc-vax-row' },
            h('span', { className: 'pc-body' }, v.name),
            h('span', { className: 'pc-vax-right' },
              h('span', { className: 'pc-caption pc-muted' }, v.until),
              h(StatusBadge, { tone: VAX[v.status] || 'neutral' }, VAX_LABEL[v.status] || v.status)
            )
          );
        })
      ),
      props.allergies ? h('div', { className: 'pc-caption pc-muted pc-passport-foot' }, 'Alergi: ' + props.allergies) : null
    );
  }

  /* ---------- ProductTile ---------- */
  function ProductTile(props) {
    var open = props.onOpen;
    var imgInner = [
      props.image ? h('img', { key: 'i', src: props.image, alt: open ? '' : props.name }) : h('span', { key: 'i', className: 'pc-caption pc-muted' }, 'Foto produk'),
      props.pickupWithGrooming ? h('span', { key: 'b', className: 'pc-pickup' }, 'Ambil saat grooming') : null
    ];
    return h('article', { className: cx('pc-card', 'pc-product', open && 'pc-product-open', props.className) },
      open
        ? h('button', { type: 'button', className: 'pc-product-img pc-product-hit', onClick: open, 'aria-label': 'Lihat detail ' + props.name }, imgInner)
        : h('div', { className: 'pc-product-img' }, imgInner),
      h('div', { className: 'pc-product-body' },
        open
          ? h('button', { type: 'button', className: 'pc-body pc-product-name pc-product-link', onClick: open }, props.name)
          : h('div', { className: 'pc-body pc-product-name' }, props.name),
        h('div', { className: 'pc-caption pc-muted' }, props.partner),
        h('div', { className: 'pc-product-row' },
          h('span', { className: 'pc-body-strong' }, rupiah(props.price)),
          h(Button, { variant: 'secondary', size: 'sm', onClick: props.onAdd, 'aria-label': 'Tambah ' + props.name }, '+ Keranjang')
        )
      )
    );
  }

  /* ---------- BottomTabBar ---------- */
  var ICONS = {
    home: 'M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z',
    services: 'M4 6h16v14H4z M4 10h16 M8 3v4 M16 3v4',
    marketplace: 'M5 8h14l-1 12H6z M9 8a3 3 0 0 1 6 0',
    passport: 'M3 5h18v14H3z M7 11a2 2 0 1 0 4 0a2 2 0 1 0-4 0 M14 9h4 M14 13h4 M6 16h6'
  };
  var TABS = [
    { id: 'home', label: 'Beranda' },
    { id: 'services', label: 'Layanan' },
    { id: 'marketplace', label: 'Belanja' },
    { id: 'passport', label: 'Passport' }
  ];
  function TabIcon(p) {
    return h('svg', { width: 24, height: 24, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true },
      h('path', { d: ICONS[p.name] }));
  }
  function BottomTabBar(props) {
    var React = window.React;
    var controlled = props.active !== undefined;
    var st = React.useState(props.defaultActive || 'home');
    var active = controlled ? props.active : st[0];
    var badges = props.badges || {};
    return h('nav', { className: cx('pc-tabbar', props.className), 'aria-label': 'Menu utama' },
      TABS.map(function (t) {
        var on = active === t.id;
        return h('button', {
          key: t.id, type: 'button', className: cx('pc-tab', on && 'pc-tab-active'), 'aria-current': on ? 'page' : undefined,
          onClick: function () { if (!controlled) st[1](t.id); if (props.onChange) props.onChange(t.id); }
        },
          h('span', { className: 'pc-tab-icon' }, h(TabIcon, { name: t.id }),
            badges[t.id] ? h('span', { className: 'pc-tab-count' }, badges[t.id]) : null),
          h('span', { className: 'pc-tab-label' }, t.label)
        );
      })
    );
  }

  var ns = window.PetCommerce || (window.PetCommerce = {});
  assign(ns, {
    Button: Button, Chip: Chip, StatusBadge: StatusBadge, BookingCard: BookingCard,
    TimeSlotPicker: TimeSlotPicker, PetPassportCard: PetPassportCard, ProductTile: ProductTile,
    BottomTabBar: BottomTabBar, formatRupiah: rupiah
  });
})();
