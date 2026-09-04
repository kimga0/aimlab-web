import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  // 相对路径：兼容 GitHub Pages 子目录部署（https://用户名.github.io/aimlab-web/）
  base: './',
  server: {
    host: true,
    port: 5173,
    watch: {
      // Windows 下避免 fs.watch 对编辑临时文件报 EBUSY 导致服务器崩溃
      usePolling: true,
      interval: 300,
    },
  },
})
