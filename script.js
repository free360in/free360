const PRODUCTS = [
  { id: 1, name: "T-Shirt",  price: 499,  img: "https://picsum.photos/seed/p1/300" },
  { id: 2, name: "Hoodie",   price: 999,  img: "https://picsum.photos/seed/p2/300" },
  { id: 3, name: "Cap",      price: 299,  img: "https://picsum.photos/seed/p3/300" },
  { id: 4, name: "Sneakers", price: 1499, img: "https://picsum.photos/seed/p4/300" },
  { id: 5, name: "Backpack", price: 799,  img: "https://picsum.photos/seed/p5/300" },
  { id: 6, name: "Watch",    price: 1999, img: "https://picsum.photos/seed/p6/300" },
];

let cart = JSON.parse(localStorage.getItem("cart") || "[]");

const grid      = document.getElementById("productGrid");
const cartCount = document.getElementById("cartCount");

function render() {
  grid.innerHTML = PRODUCTS.map((p) => `
    <div class="product-card">
      <img src="${p.img}" alt="${p.name}" loading="lazy" />
      <h3>${p.name}</h3>
      <span class="price">₹${p.price}</span>
      <button data-id="${p.id}" type="button">Add to Cart</button>
    </div>
  `).join("");

  cartCount.textContent = cart.reduce((s, i) => s + i.qty, 0);
}

grid.addEventListener("click", (e) => {
  const btn = e.target.closest("button[data-id]");
  if (!btn) return;

  const id = Number(btn.dataset.id);
  const item = cart.find((i) => i.id === id);
  if (item) item.qty += 1;
  else cart.push({ id, qty: 1 });

  localStorage.setItem("cart", JSON.stringify(cart));
  render();
});

document.addEventListener("DOMContentLoaded", render);
