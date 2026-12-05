-- ============================================================================
-- カラースキーム (Ghostty と同じ TokyoNight)
-- 背景の明暗はターミナルから自動判定され、ライトなら day、ダークなら night になる
-- ============================================================================

vim.pack.add({ 'https://github.com/folke/tokyonight.nvim' }, { confirm = false })

-- オフラインなどでインストールできなかったときは標準の配色のまま起動する
local ok, tokyonight = pcall(require, 'tokyonight')
if not ok then
  return
end

tokyonight.setup({
  style = 'night',
  light_style = 'day',
  transparent = true, -- Ghostty の背景透過をそのまま見せる
})

vim.cmd.colorscheme('tokyonight')
