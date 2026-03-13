async function fetchJson(url, options) {
  const response = await fetch(url, options);
  const contentType = response.headers.get("content-type") || "";

  if (!response.ok) {
    const message = contentType.includes("application/json")
      ? (await response.json()).error
      : await response.text();
    throw new Error(message || "Request failed");
  }

  return contentType.includes("application/json") ? response.json() : response.text();
}

async function loadProfile() {
  const profileTarget = document.getElementById("profile-result");
  const orderTarget = document.getElementById("order-result");
  const commentForm = document.getElementById("comment-form");
  const orderForm = document.getElementById("order-form");

  try {
    const me = await fetchJson("/api/me");
    profileTarget.textContent = JSON.stringify(me, null, 2);
  } catch (error) {
    profileTarget.textContent = error.message;
  }

  orderForm?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const formData = new FormData(orderForm);
    const id = formData.get("orderId");

    try {
      const order = await fetchJson(`/api/orders?id=${encodeURIComponent(id)}`);
      orderTarget.textContent = JSON.stringify(order, null, 2);
    } catch (error) {
      orderTarget.textContent = error.message;
    }
  });

  commentForm?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const formData = new FormData(commentForm);
    const payload = {
      author: formData.get("author"),
      body: formData.get("body")
    };

    try {
      await fetchJson("/api/comments", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify(payload)
      });
      window.location.reload();
    } catch (error) {
      alert(error.message);
    }
  });
}

loadProfile();
