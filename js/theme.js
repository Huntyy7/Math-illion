/**
 * js/theme.js
 * The dark mode button, next to the sound button. The game starts light, and each browser remembers its own choice.
 * index.html and privacy.html apply a saved choice before the page draws.
 */
export const THEME_KEY = 'mathillion_theme';
const BAR_COLOURS = { light: '#f4f4f7', dark: '#111115' };

export const getTheme = (root = document.documentElement) => (root.dataset.theme === 'dark' ? 'dark' : 'light');

function setTheme(theme) {
  if (theme === 'dark') document.documentElement.dataset.theme = 'dark';
  else delete document.documentElement.dataset.theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', BAR_COLOURS[theme]);
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    // It still changes, but won't be remembered
  }
}

export function mountThemeToggle() {
  const actions = document.querySelector('.header-actions');
  if (!actions || document.getElementById('theme-toggle-btn')) return;

  const button = document.createElement('button');
  button.id = 'theme-toggle-btn';
  button.type = 'button';
  button.className = 'header-home-btn header-sound-btn';

  const drawLabel = () => {
    const isDark = getTheme() === 'dark';
    button.textContent = isDark ? '☀️' : '🌙';
    button.title = isDark ? 'Light mode' : 'Dark mode';
    button.setAttribute('aria-label', isDark ? 'Switch to light mode' : 'Switch to dark mode');
  };

  drawLabel();
  button.addEventListener('click', () => {
    setTheme(getTheme() === 'dark' ? 'light' : 'dark');
    drawLabel();
  });
  actions.prepend(button);
}
