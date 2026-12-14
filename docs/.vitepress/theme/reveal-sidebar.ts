import { useRoute } from "vitepress";
import { nextTick, onMounted, watch } from "vue";

/**
 * The Component Library's sidebar lists every component, far more entries than
 * fit on screen, and VitePress opens it scrolled to the top. When a page opens,
 * scroll the sidebar so the current page's entry is centered, unless it is
 * already visible: clicking a visible entry never moves the list.
 */
export function useRevealActiveSidebarItem() {
  const route = useRoute();

  const reveal = () =>
    nextTick(() => {
      const sidebar = document.querySelector<HTMLElement>(".VPSidebar");
      const item = sidebar?.querySelector<HTMLElement>(".VPSidebarItem.is-active > .item");
      if (!sidebar || !item) return;
      const view = sidebar.getBoundingClientRect();
      const box = item.getBoundingClientRect();
      // The nav bar overlays the top of the sidebar on wide screens.
      const top = view.top + parseFloat(getComputedStyle(sidebar).paddingTop);
      if (box.top >= top && box.bottom <= view.bottom) return;
      sidebar.scrollTop += box.top - (top + view.bottom - box.height) / 2;
    });

  onMounted(reveal);
  watch(() => route.path, reveal);
}
