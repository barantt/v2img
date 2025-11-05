// V2EX页面截图功能
class V2EXCapture {
  constructor() {
    this.isCapturing = false;
    this.setupMessageListener();
  }

  setupMessageListener() {
    chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
      if (request.action === "capture" && !this.isCapturing) {
        this.capturePage(request.options || {});
      }
    });
  }

  // 获取V2EX主内容区域
  getMainContent(options = {}) {
    const { captureType = 'topic', includeHeader = true } = options;

    if (captureType === 'full') {
      // 完整页面模式
      return document.body;
    }

    // 帖子内容模式
    const contentSelector = '.box[style*="border-bottom: 0px"]'
    const element = document.querySelector(contentSelector);

    if (!element) {
      return document.body;
    }

    return element; // 返回原始元素，在capturePage中进行处理
  }

  // 高亮显示要截图的区域
  highlightElement(element) {
    element.style.transition = 'box-shadow 0.3s ease';
    element.style.boxShadow = '0 0 20px rgba(59, 130, 246, 0.8)';

    setTimeout(() => {
      element.style.boxShadow = '';
    }, 2000);
  }

  // 截图页面
  async capturePage(options = {}) {
    if (this.isCapturing) return;

    this.isCapturing = true;
    this.showCaptureNotification('准备截图...');

    try {
      const mainContent = this.getMainContent(options);
      console.log('mainContent.scrollWidth', mainContent.scrollWidth, mainContent.width)
      console.log('mainContent.scrollHeight', mainContent.scrollHeight, mainContent.height)
      // 如果选择高亮显示，先高亮要截图的区域
      if (options.highlightArea !== false) {
        this.highlightElement(mainContent);
        // 等待高亮动画完成
        await this.sleep(300);
      }

      // 预处理跨域图片
      await this.preprocessCrossOriginImages(mainContent, options.handleCorsImages);

        // 计算正确的截图尺寸
      const contentRect = mainContent.getBoundingClientRect();
      const scrollWidth = Math.max(
        mainContent.scrollWidth || contentRect.width,
        contentRect.width
      );

      // 使用智能高度计算
      const calculatedHeight = this.calculateContentHeight(mainContent);
      const scrollHeight = Math.max(
        calculatedHeight,
        mainContent.scrollHeight || contentRect.height,
        contentRect.height
      );

      console.log('计算截图尺寸:', {
        scrollWidth,
        scrollHeight,
        calculatedHeight,
        originalScrollHeight: mainContent.scrollHeight,
        contentRectHeight: contentRect.height,
        clientWidth: mainContent.clientWidth,
        clientHeight: mainContent.clientHeight
      });

      // 克隆元素以避免修改原始DOM
      const clonedElement = mainContent.cloneNode(true);

      // 设置克隆元素的样式以确保正确的尺寸
      clonedElement.style.width = scrollWidth + 'px';
      clonedElement.style.height = scrollHeight + 'px';
      clonedElement.style.maxWidth = 'none';
      clonedElement.style.maxHeight = 'none';
      clonedElement.style.overflow = 'visible';
      clonedElement.style.position = 'static';
      clonedElement.style.backgroundColor = 'white';

      // 创建一个临时容器来确保正确的尺寸
      const tempContainer = document.createElement('div');
      tempContainer.style.cssText = `
        position: absolute;
        left: -9999px;
        top: -9999px;
        width: ${scrollWidth}px;
        height: ${scrollHeight}px;
        background: white;
        overflow: visible;
      `;
      tempContainer.appendChild(clonedElement);
      document.body.appendChild(tempContainer);

      // 等待DOM更新和图片加载
      await this.sleep(200);

      // 使用html2canvas截图，添加多重错误处理
      let canvas;
      try {
        canvas = await html2canvas(tempContainer, {
          backgroundColor: '#ffffff',
          scale: 2, // 提高图片质量
          useCORS: true,
          allowTaint: true,
          scrollX: 0,
          scrollY: 0,
          width: scrollWidth,
          height: scrollHeight,
          onclone: (clonedDoc) => {
            // 在克隆文档中处理图片
            return this.handleImagesInClonedDoc(clonedDoc);
          },
          timeout: 15000 // 增加超时时间
        });
      } catch (error) {
        console.warn('First attempt failed, trying with different settings:', error);

        // 备用方案：使用更宽松的设置
        try {
          canvas = await html2canvas(tempContainer, {
            backgroundColor: '#ffffff',
            scale: 1.5, // 降低缩放比例
            useCORS: false, // 关闭CORS
            allowTaint: true, // 允许污染
            scrollX: 0,
            scrollY: 0,
            width: scrollWidth,
            height: scrollHeight,
            ignoreElements: (element) => {
              // 忽略无法加载的图片
              return element.tagName === 'IMG' && element.naturalWidth === 0;
            },
            timeout: 10000
          });
        } catch (secondError) {
          console.error('All capture attempts failed:', secondError);
          throw new Error('截图失败，可能由于跨域图片加载问题');
        }
      } finally {
        // 清理临时容器
        if (tempContainer.parentNode) {
          tempContainer.parentNode.removeChild(tempContainer);
        }
      }

      // 裁剪空白区域
      const croppedCanvas = this.cropCanvas(canvas);

      // 转换为blob并下载
      croppedCanvas.toBlob((blob) => {
        const url = URL.createObjectURL(blob);
        const filename = this.generateFilename(options);

        // 创建下载链接
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        a.click();

        // 清理
        setTimeout(() => {
          URL.revokeObjectURL(url);
          this.hideNotification();
          this.isCapturing = false;
        }, 1000);

        this.showCaptureNotification('截图完成！');
        setTimeout(() => this.hideNotification(), 2000);
      }, 'image/png', 1.0);

    } catch (error) {
      console.error('截图失败:', error);
      this.showErrorNotification('截图失败，请重试');
      this.isCapturing = false;
    }
  }

  // 生成文件名
  generateFilename(options = {}) {
    const now = new Date();
    const timestamp = now.getFullYear() +
                     String(now.getMonth() + 1).padStart(2, '0') +
                     String(now.getDate()).padStart(2, '0') + '_' +
                     String(now.getHours()).padStart(2, '0') +
                     String(now.getMinutes()).padStart(2, '0') +
                     String(now.getSeconds()).padStart(2, '0');

    // 尝试获取页面标题
    const title = document.title || 'v2ex';
    const cleanTitle = title.replace(/[^\w\u4e00-\u9fa5]/g, '_').substring(0, 50);

    // 根据截图类型添加前缀
    const prefix = options.captureType === 'full' ? 'v2ex_full' : 'v2ex_topic';

    return `${prefix}_${cleanTitle}_${timestamp}.png`;
  }

  // 显示截图通知
  showCaptureNotification(message) {
    this.hideNotification(); // 先隐藏已存在的通知

    const notification = document.createElement('div');
    notification.id = 'v2ex-capture-notification';
    notification.textContent = message;
    notification.style.cssText = `
      position: fixed;
      top: 20px;
      right: 20px;
      background: #3b82f6;
      color: white;
      padding: 12px 20px;
      border-radius: 8px;
      font-size: 14px;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      box-shadow: 0 4px 12px rgba(0,0,0,0.15);
      z-index: 10000;
      transition: all 0.3s ease;
      transform: translateX(0);
    `;

    document.body.appendChild(notification);
  }

  // 显示错误通知
  showErrorNotification(message) {
    this.hideNotification();

    const notification = document.createElement('div');
    notification.id = 'v2ex-capture-notification';
    notification.textContent = message;
    notification.style.cssText = `
      position: fixed;
      top: 20px;
      right: 20px;
      background: #ef4444;
      color: white;
      padding: 12px 20px;
      border-radius: 8px;
      font-size: 14px;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      box-shadow: 0 4px 12px rgba(0,0,0,0.15);
      z-index: 10000;
      transition: all 0.3s ease;
      transform: translateX(0);
    `;

    document.body.appendChild(notification);
  }

  // 隐藏通知
  hideNotification() {
    const existing = document.getElementById('v2ex-capture-notification');
    if (existing) {
      existing.style.transform = 'translateX(400px)';
      setTimeout(() => existing.remove(), 300);
    }
  }

  // 预处理跨域图片
  async preprocessCrossOriginImages(element, handleCors = true) {
    if (!handleCors) {
      // 如果用户选择不处理跨域图片，只添加crossOrigin属性
      const images = element.querySelectorAll('img');
      images.forEach(img => {
        if (this.isCrossOrigin(img.src)) {
          img.crossOrigin = 'anonymous';
        }
      });
      return;
    }

    const images = element.querySelectorAll('img');
    const crossOriginImages = [];

    // 找出所有跨域图片
    images.forEach(img => {
      if (this.isCrossOrigin(img.src)) {
        crossOriginImages.push(img);
      }
    });

    if (crossOriginImages.length === 0) {
      return;
    }

    this.showCaptureNotification(`正在处理 ${crossOriginImages.length} 张跨域图片...`);

    // 处理跨域图片
    const promises = crossOriginImages.map(async (img, index) => {
      try {
        const dataUrl = await this.getImageViaProxy(img.src);
        if (dataUrl) {
          img.src = dataUrl;
          img.crossOrigin = 'anonymous';
        }
      } catch (error) {
        console.warn(`Failed to load image ${img.src}:`, error);
        // 如果代理失败，尝试添加crossOrigin属性
        img.crossOrigin = 'anonymous';
      }
    });

    await Promise.all(promises);
  }

  // 检查是否为跨域图片
  isCrossOrigin(url) {
    try {
      const imgDomain = new URL(url).hostname;
      const currentDomain = window.location.hostname;
      return imgDomain !== currentDomain;
    } catch {
      return false;
    }
  }

  // 通过代理获取图片
  async getImageViaProxy(url) {
    return new Promise((resolve, reject) => {
      chrome.runtime.sendMessage(
        { action: "proxyImage", url: url },
        (response) => {
          if (response && response.success) {
            resolve(response.dataUrl);
          } else {
            reject(new Error(response?.error || 'Failed to proxy image'));
          }
        }
      );
    });
  }

  // 处理克隆文档中的图片
  async handleImagesInClonedDoc(clonedDoc) {
    const images = clonedDoc.querySelectorAll('img');

    for (const img of images) {
      // 添加crossOrigin属性
      if (!img.crossOrigin) {
        img.crossOrigin = 'anonymous';
      }

      // 为图片添加错误处理
      img.onerror = function() {
        // 如果图片加载失败，用占位符替换
        this.style.display = 'none';
      };
    }
  }

  // 智能计算元素的完整内容高度
  calculateContentHeight(element) {
    // 获取所有子元素
    const children = element.children;
    let totalHeight = 0;
    let maxHeight = 0;

    // 计算所有子元素的总高度
    for (let child of children) {
      const rect = child.getBoundingClientRect();
      const style = window.getComputedStyle(child);
      const marginTop = parseInt(style.marginTop) || 0;
      const marginBottom = parseInt(style.marginBottom) || 0;

      const childHeight = rect.height + marginTop + marginBottom;
      totalHeight += childHeight;
      maxHeight = Math.max(maxHeight, rect.height);
    }

    // 检查元素的scrollHeight
    const scrollHeight = element.scrollHeight;
    const clientHeight = element.clientHeight;

    console.log('高度计算详情:', {
      totalHeight,
      scrollHeight,
      clientHeight,
      maxHeight,
      offsetHeight: element.offsetHeight
    });

    // 返回最合理的高度值
    return Math.max(
      totalHeight + 20, // 总高度 + 一些边距
      scrollHeight,
      clientHeight + 50, // 客户端高度 + 边距
      maxHeight * 1.5 // 最大高度的1.5倍
    );
  }

  // 裁剪Canvas以移除空白区域
  cropCanvas(canvas) {
    const ctx = canvas.getContext('2d');
    const width = canvas.width;
    const height = canvas.height;

    // 获取图像数据
    const imageData = ctx.getImageData(0, 0, width, height);
    const data = imageData.data;

    // 查找非空白区域的边界
    let minX = width, minY = height, maxX = 0, maxY = 0;

    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const index = (y * width + x) * 4;
        const alpha = data[index + 3]; // Alpha通道

        // 如果像素不透明（alpha > 0）
        if (alpha > 0) {
          minX = Math.min(minX, x);
          minY = Math.min(minY, y);
          maxX = Math.max(maxX, x);
          maxY = Math.max(maxY, y);
        }
      }
    }

    // 添加一些边距
    const padding = 20;
    minX = Math.max(0, minX - padding);
    minY = Math.max(0, minY - padding);
    maxX = Math.min(width - 1, maxX + padding);
    maxY = Math.min(height - 1, maxY + padding);

    const cropWidth = maxX - minX + 1;
    const cropHeight = maxY - minY + 1;

    console.log('裁剪信息:', {
      原始尺寸: { width, height },
      边界: { minX, minY, maxX, maxY },
      裁剪后尺寸: { width: cropWidth, height: cropHeight }
    });

    // 如果没有找到内容，返回原始canvas
    if (minX > maxX || minY > maxY) {
      console.warn('未找到有效内容，返回原始canvas');
      return canvas;
    }

    // 创建新的裁剪后的canvas
    const croppedCanvas = document.createElement('canvas');
    const croppedCtx = croppedCanvas.getContext('2d');
    croppedCanvas.width = cropWidth;
    croppedCanvas.height = cropHeight;

    // 复制裁剪区域
    croppedCtx.drawImage(canvas, minX, minY, cropWidth, cropHeight, 0, 0, cropWidth, cropHeight);

    return croppedCanvas;
  }

  // 工具函数：延迟
  sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}

// 初始化截图功能
const v2exCapture = new V2EXCapture();