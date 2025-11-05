// 创建右键菜单
chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({
    id: "capture-v2ex",
    title: "截图V2EX页面内容",
    contexts: ["page"],
    documentUrlPatterns: ["https://www.v2ex.com/*", "https://v2ex.com/*"]
  });
});

// 处理右键菜单点击
chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId === "capture-v2ex") {
    chrome.tabs.sendMessage(tab.id, { action: "capture" });
  }
});

// 处理快捷键命令
chrome.commands.onCommand.addListener((command, tab) => {
  if (command === "capture-v2ex") {
    chrome.tabs.sendMessage(tab.id, { action: "capture" });
  }
});

// 处理跨域图片代理请求
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === "capture") {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      if (tabs[0]) {
        chrome.tabs.sendMessage(tabs[0].id, {
          action: "capture",
          options: request.options || {}
        });
      }
    });
  } else if (request.action === "proxyImage") {
    // 代理获取图片
    fetch(request.url)
      .then(response => response.blob())
      .then(blob => {
        const reader = new FileReader();
        reader.onloadend = () => {
          sendResponse({
            success: true,
            dataUrl: reader.result
          });
        };
        reader.readAsDataURL(blob);
      })
      .catch(error => {
        sendResponse({
          success: false,
          error: error.message
        });
      });
    return true; // 保持消息通道开放
  }
});

// 添加webRequest监听器来处理CORS
chrome.webRequest.onHeadersReceived.addListener(
  (details) => {
    const responseHeaders = details.responseHeaders || [];

    // 添加CORS头
    responseHeaders.push({
      name: 'Access-Control-Allow-Origin',
      value: '*'
    });

    responseHeaders.push({
      name: 'Access-Control-Allow-Methods',
      value: 'GET, POST, PUT, DELETE, OPTIONS'
    });

    return { responseHeaders };
  },
  { urls: ['<all_urls>'] },
  ['blocking', 'responseHeaders']
);