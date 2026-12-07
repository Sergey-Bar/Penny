import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ProfileAvatar } from "@/components/profiles/profile-avatar";

describe("ProfileAvatar", () => {
  it("renders the selected gallery art", () => {
    const { container } = render(
      <ProfileAvatar profile={{ id: 1, name: "Dana", avatarEmoji: "@fox" }} />,
    );
    expect(container.querySelector('[data-avatar-id="fox"]')).toBeInTheDocument();
  });

  it("keeps the legacy penguin id working", () => {
    const { container } = render(
      <ProfileAvatar profile={{ id: 2, name: "Old", avatarEmoji: "@penguin" }} />,
    );
    expect(container.querySelector('[data-avatar-id="peng"]')).toBeInTheDocument();
  });

  it("keeps the photo and the generated face as the outer fallbacks", () => {
    const photo = render(
      <ProfileAvatar
        profile={{
          id: 3,
          name: "Photo",
          avatarEmoji: "@fox",
          avatarPhoto: "data:image/jpeg;base64,AA==",
        }}
      />,
    );
    expect(photo.container.querySelector("img")).toBeInTheDocument();
    expect(photo.container.querySelector('[data-avatar-id="fox"]')).toBeNull();

    const face = render(<ProfileAvatar profile={{ id: 4, name: "Face" }} />);
    expect(face.container.querySelector("img")).toBeNull();
    expect(face.container.querySelector("[data-avatar-id]")).toBeNull();
    expect(face.container.querySelector("svg")).toBeInTheDocument();
  });
});
