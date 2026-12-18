(() => {
  const update = () => {
    document.querySelectorAll('.row.click').forEach(row => {
      if (row.querySelector('button,input,textarea,select,a')) return;
      row.setAttribute('role','button');
      row.tabIndex=0;
    });
    document.querySelectorAll('nav button').forEach(button => {
      if (button.classList.contains('tab')) button.setAttribute('aria-current','page');
      else button.removeAttribute('aria-current');
    });
    const panel=document.querySelector('.shade article');
    if (panel) {
      panel.setAttribute('role','dialog');
      const heading=panel.querySelector('h2');
      if(heading?.textContent?.trim()) panel.setAttribute('aria-label',heading.textContent.trim());
    }
  };
  document.addEventListener('keydown', event => {
    const row=event.target;
    if (row instanceof HTMLElement && row.matches('.row.click[role=button]') && ['Enter',' '].includes(event.key)) {
      event.preventDefault();
      row.click();
    }
  });
  const start = () => {
    const root=document.querySelector('#root');
    if(root) new MutationObserver(update).observe(root,{childList:true,subtree:true,attributes:true,attributeFilter:['class']});
    update();
  };
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',start,{once:true});
  else start();
})();
