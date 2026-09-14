/**
 * mobile-menu.js — Мобильная навигация и удобный интерфейс для «Синтез Вкуса»
 */

(function () {
  'use strict';

  function initMobileMenu() {
    var navbar = document.getElementById('navbar') || document.querySelector('.navbar');
    if (!navbar) return;

    // 1. Находим контейнер ссылок навбара
    var navbarLinks = navbar.querySelector('.navbar__links');

    // 2. Создаем кнопку бургер-меню в навбаре (если её нет)
    var burgerBtn = document.getElementById('navbar-burger');
    if (!burgerBtn) {
      burgerBtn = document.createElement('button');
      burgerBtn.id = 'navbar-burger';
      burgerBtn.className = 'navbar__burger';
      burgerBtn.setAttribute('aria-label', 'Открыть меню');
      burgerBtn.innerHTML = '<span></span><span></span><span></span>';
      navbar.appendChild(burgerBtn);
    }

    // 3. Создаем структуру выезжающего мобильного меню (Drawer)
    var drawer = document.getElementById('mobile-menu-drawer');
    if (!drawer) {
      drawer = document.createElement('div');
      drawer.id = 'mobile-menu-drawer';
      drawer.className = 'mobile-menu-drawer';

      var currentPath = window.location.pathname.split('/').pop() || 'index.html';

      var tapsGridHtml = '';
      for (var i = 1; i <= 28; i++) {
        var numStr = i < 10 ? '0' + i : '' + i;
        tapsGridHtml += '<a href="tap-' + i + '.html" class="mobile-tap-btn">' + numStr + '</a>';
      }

      drawer.innerHTML = 
        '<div class="mobile-menu-overlay" id="mobile-menu-overlay"></div>' +
        '<div class="mobile-menu-panel">' +
          '<div class="mobile-menu-header">' +
            '<div class="mobile-menu-brand">' +
              '<img src="assets/logo_navbar.png" alt="Синтез Вкуса" />' +
            '</div>' +
            '<button class="mobile-menu-close" id="mobile-menu-close" aria-label="Закрыть меню">✕</button>' +
          '</div>' +
          '<nav class="mobile-menu-nav">' +
            '<a href="index.html" class="mobile-nav-link ' + (currentPath === 'index.html' || currentPath === '' ? 'active' : '') + '">' +
              '<span class="mobile-nav-icon">🏠</span> Главная' +
            '</a>' +
            '<a href="menu.html" class="mobile-nav-link ' + (currentPath === 'menu.html' ? 'active' : '') + '">' +
              '<span class="mobile-nav-icon">🍺</span> Ассортимент меню (28 кранов)' +
            '</a>' +
            '<a href="contacts.html" class="mobile-nav-link ' + (currentPath === 'contacts.html' ? 'active' : '') + '">' +
              '<span class="mobile-nav-icon">📞</span> Контакты' +
            '</a>' +
          '</nav>' +
          '<div class="mobile-menu-theme-row" id="mobile-drawer-theme-wrap"></div>' +
          '<div class="mobile-taps-section">' +
            '<div class="mobile-taps-title">Быстрый выбор крана</div>' +
            '<div class="mobile-taps-grid">' + tapsGridHtml + '</div>' +
          '</div>' +
        '</div>';

      document.body.appendChild(drawer);
    }

    // 4. Синхронизируем кнопку темы на странице menu.html
    var mainThemeBtn = document.getElementById('theme-toggle');
    var drawerThemeWrap = document.getElementById('mobile-drawer-theme-wrap');
    if (mainThemeBtn && drawerThemeWrap && !drawerThemeWrap.children.length) {
      var drawerThemeBtn = document.createElement('button');
      drawerThemeBtn.className = 'mobile-theme-toggle';
      drawerThemeBtn.id = 'mobile-drawer-theme-btn';
      drawerThemeBtn.innerHTML = '<span class="icon">☀/🌙</span> Сменить тему оформления';
      drawerThemeBtn.addEventListener('click', function () {
        mainThemeBtn.click();
      });
      drawerThemeWrap.appendChild(drawerThemeBtn);
    }

    // 5. Функции открытия / закрытия меню
    function openMenu() {
      burgerBtn.classList.add('active');
      drawer.classList.add('is-open');
      document.body.classList.add('mobile-menu-open');
    }

    function closeMenu() {
      burgerBtn.classList.remove('active');
      drawer.classList.remove('is-open');
      document.body.classList.remove('mobile-menu-open');
    }

    function toggleMenu() {
      if (drawer.classList.contains('is-open')) {
        closeMenu();
      } else {
        openMenu();
      }
    }

    // События
    burgerBtn.addEventListener('click', function (e) {
      e.stopPropagation();
      toggleMenu();
    });

    var overlay = document.getElementById('mobile-menu-overlay');
    if (overlay) {
      overlay.addEventListener('click', closeMenu);
    }

    var closeBtn = document.getElementById('mobile-menu-close');
    if (closeBtn) {
      closeBtn.addEventListener('click', closeMenu);
    }

    // Закрытие при клике по ссылкам в меню
    var links = drawer.querySelectorAll('a');
    for (var k = 0; k < links.length; k++) {
      links[k].addEventListener('click', closeMenu);
    }

    // Закрытие по клавише Esc
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && drawer.classList.contains('is-open')) {
        closeMenu();
      }
    });

    // 6. Быстрый поиск / фильтрация пива на странице menu.html
    initBeerSearch();
  }

  function initBeerSearch() {
    var beerGrid = document.getElementById('beer-grid');
    if (!beerGrid) return;

    var menuContent = document.querySelector('.menu__content');
    if (!menuContent || document.getElementById('mobile-beer-search')) return;

    // Вставляем компактную строку поиска над сеткой
    var searchWrap = document.createElement('div');
    searchWrap.className = 'mobile-beer-search-wrap';
    searchWrap.id = 'mobile-beer-search-wrap';
    searchWrap.innerHTML = 
      '<div class="mobile-search-inner">' +
        '<span class="mobile-search-icon">🔍</span>' +
        '<input type="text" id="mobile-beer-search" placeholder="Поиск по названию, стилю или № крана..." aria-label="Поиск пива" />' +
        '<button type="button" id="mobile-search-clear" class="mobile-search-clear" style="display:none;">✕</button>' +
      '</div>';

    var gridHeader = document.querySelector('.beer-grid-header');
    if (gridHeader) {
      menuContent.insertBefore(searchWrap, gridHeader);
    } else {
      menuContent.insertBefore(searchWrap, beerGrid);
    }

    var input = document.getElementById('mobile-beer-search');
    var clearBtn = document.getElementById('mobile-search-clear');

    if (input) {
      input.addEventListener('input', function () {
        var query = this.value.toLowerCase().trim();
        clearBtn.style.display = query ? 'flex' : 'none';

        var cards = beerGrid.querySelectorAll('.beer-card');
        for (var i = 0; i < cards.length; i++) {
          var card = cards[i];
          var text = card.textContent.toLowerCase();
          if (!query || text.indexOf(query) !== -1) {
            card.style.display = '';
          } else {
            card.style.display = 'none';
          }
        }
      });

      clearBtn.addEventListener('click', function () {
        input.value = '';
        input.dispatchEvent(new Event('input'));
        input.focus();
      });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initMobileMenu);
  } else {
    initMobileMenu();
  }
})();
