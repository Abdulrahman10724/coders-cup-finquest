import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";

const router = vi.hoisted(() => ({ push: vi.fn(), prefetch: vi.fn(), replace: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("next/image", () => ({ default: (props: { alt: string }) => <span data-image={props.alt} /> }));
vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: ReactNode }) => <a href={href} {...rest}>{children}</a>,
}));

import Home from "@/app/page";
import { scenes } from "@/features/story/scenes";

describe("landing page", () => {
  it("has only the header, hero and story, with a single login link and no Ninth Bell", () => {
    const { container } = render(<Home />);
    expect(screen.getByRole("heading", { level: 1, name: "FINQUEST" })).toBeInTheDocument();
    expect(screen.getByText("Uncover the conspiracy. Follow the evidence to Vault Zero. Protect Gringotts.")).toBeInTheDocument();
    expect(container.textContent).not.toMatch(/ninth bell/i);
    const loginLinks = Array.from(container.querySelectorAll('a[href="/login"]'));
    expect(loginLinks).toHaveLength(1);
    expect(screen.queryByText(/Duration|Team Size/i)).not.toBeInTheDocument();
    expect(container.querySelector("footer")).toBeNull();
  });

  it("tells the six story chapters verbatim and ends with Enter the Bank", () => {
    render(<Home />);
    for (const scene of scenes) {
      expect(screen.getByText(scene.heading)).toBeInTheDocument();
      expect(screen.getByText(scene.text)).toBeInTheDocument();
    }
    expect(screen.getAllByRole("button", { name: /Enter the Bank/ })).toHaveLength(2);
  });

  it("prefetches /login before the door transition and navigates within a second", async () => {
    render(<Home />);
    const started = performance.now();
    const enter = screen.getAllByRole("button", { name: /Enter the Bank/ })[0];
    fireEvent.click(enter);
    fireEvent.click(enter); // double click never navigates twice
    expect(router.prefetch).toHaveBeenCalledWith("/login");
    await waitFor(() => expect(router.push).toHaveBeenCalledWith("/login"), { timeout: 1000 });
    expect(performance.now() - started).toBeLessThan(1000);
    expect(router.push).toHaveBeenCalledTimes(1);
  });
});
