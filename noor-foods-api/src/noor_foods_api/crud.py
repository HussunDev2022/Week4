from typing import Any

from sqlalchemy.orm import selectinload
from sqlmodel import Session, col, select

from .models import (
    Category,
    CategoryCreate,
    City,
    Customer,
    Order,
    OrderCreate,
    OrderItem,
    OrderStatus,
    OrderUpdate,
    Product,
    ProductCreate,
    ProductUpdate,
    SoftDeletedItem,
    utc_now,
)


def list_categories(session: Session) -> list[Category]:
    statement = select(Category).order_by(col(Category.category_id))
    return list(session.exec(statement).all())


def get_category(session: Session, category_id: int) -> Category | None:
    return session.get(Category, category_id)


def create_category(session: Session, payload: CategoryCreate) -> Category:
    category = Category.model_validate(payload)
    session.add(category)
    session.commit()
    session.refresh(category)
    return category


def _deleted_ids_subquery(entity_type: str) -> Any:
    return select(SoftDeletedItem.entity_id).where(
        SoftDeletedItem.entity_type == entity_type
    )


def list_products(
    session: Session,
    *,
    category_id: int | None = None,
    search: str | None = None,
    in_stock: bool | None = None,
    limit: int = 20,
    offset: int = 0,
) -> list[Product]:
    statement = select(Product).where(
        col(Product.product_id).not_in(_deleted_ids_subquery("product"))
    )

    if category_id is not None:
        statement = statement.where(Product.category_id == category_id)
    if search is not None:
        statement = statement.where(col(Product.name).ilike(f"%{search}%"))
    if in_stock is True:
        statement = statement.where(Product.stock_quantity > 0)
    if in_stock is False:
        statement = statement.where(Product.stock_quantity == 0)

    statement = (
        statement.order_by(col(Product.product_id)).offset(offset).limit(limit)
    )
    return list(session.exec(statement).all())


def get_product(session: Session, product_id: int) -> Product | None:
    statement = select(Product).where(
        Product.product_id == product_id,
        col(Product.product_id).not_in(_deleted_ids_subquery("product")),
    )
    return session.exec(statement).first()


def create_product(session: Session, payload: ProductCreate) -> Product:
    product = Product.model_validate(payload)
    session.add(product)
    session.commit()
    session.refresh(product)
    return product


def update_product(
    session: Session, product: Product, payload: ProductUpdate
) -> Product:
    product.sqlmodel_update(payload.model_dump(exclude_unset=True))
    session.add(product)
    session.commit()
    session.refresh(product)
    return product


def archive_deleted_item(
    session: Session,
    *,
    entity_type: str,
    entity_id: int,
    data: dict[str, Any],
) -> SoftDeletedItem:
    archived = SoftDeletedItem(
        entity_type=entity_type,
        entity_id=entity_id,
        data=data,
    )
    session.add(archived)
    return archived


def list_soft_deleted_items(
    session: Session,
    *,
    entity_type: str | None = None,
    limit: int = 20,
    offset: int = 0,
) -> list[SoftDeletedItem]:
    statement = select(SoftDeletedItem)
    if entity_type is not None:
        statement = statement.where(SoftDeletedItem.entity_type == entity_type)
    statement = (
        statement.order_by(col(SoftDeletedItem.deleted_at).desc())
        .offset(offset)
        .limit(limit)
    )
    return list(session.exec(statement).all())


def delete_product(session: Session, product: Product) -> None:
    assert product.product_id is not None
    archive_deleted_item(
        session,
        entity_type="product",
        entity_id=product.product_id,
        data=product.model_dump(mode="json"),
    )
    session.commit()


def list_orders(
    session: Session,
    *,
    customer_id: int | None = None,
    order_status: OrderStatus | None = None,
    city: str | None = None,
    limit: int = 20,
    offset: int = 0,
) -> list[Order]:
    statement = (
        select(Order)
        .options(selectinload(Order.customer))  # type: ignore[arg-type]
        .where(col(Order.order_id).not_in(_deleted_ids_subquery("order")))
    )

    if customer_id is not None:
        statement = statement.where(Order.customer_id == customer_id)
    if order_status is not None:
        statement = statement.where(Order.status == order_status)
    if city is not None:
        statement = statement.join(Customer).join(City).where(City.name == city)

    statement = (
        statement.order_by(col(Order.order_id).desc())
        .offset(offset)
        .limit(limit)
    )
    return list(session.exec(statement).all())


def get_order(session: Session, order_id: int) -> Order | None:
    statement = (
        select(Order)
        .options(
            selectinload(Order.customer),  # type: ignore[arg-type]
            selectinload(Order.items).selectinload(OrderItem.product),  # type: ignore[arg-type]
        )
        .where(
            Order.order_id == order_id,
            col(Order.order_id).not_in(_deleted_ids_subquery("order")),
        )
    )
    return session.exec(statement).first()


def create_order(session: Session, payload: OrderCreate) -> Order:
    if session.get(Customer, payload.customer_id) is None:
        raise LookupError("Customer not found")

    product_ids = [item.product_id for item in payload.items]
    if len(product_ids) != len(set(product_ids)):
        raise ValueError("Duplicate product_id in order items")

    products = list(
        session.exec(
            select(Product).where(
                col(Product.product_id).in_(product_ids),
                col(Product.product_id).not_in(_deleted_ids_subquery("product")),
            )
        ).all()
    )
    products_by_id = {
        product.product_id: product
        for product in products
        if product.product_id is not None
    }
    missing = [pid for pid in product_ids if pid not in products_by_id]
    if missing:
        raise LookupError(f"Product not found: {missing[0]}")

    order = Order(
        customer_id=payload.customer_id,
        rider_id=payload.rider_id,
        discount_code=payload.discount_code,
        delivery_fee=payload.delivery_fee,
    )
    session.add(order)
    session.flush()
    assert order.order_id is not None

    for item in payload.items:
        product = products_by_id[item.product_id]
        session.add(
            OrderItem(
                order_id=order.order_id,
                product_id=item.product_id,
                quantity=item.quantity,
                unit_price=product.unit_price,
            )
        )

    session.commit()
    created = get_order(session, order.order_id)
    assert created is not None
    return created


def update_order(
    session: Session, order: Order, payload: OrderUpdate
) -> Order:
    updates = payload.model_dump(exclude_unset=True)

    if "status" in updates and updates["status"] is None:
        raise ValueError("status cannot be null")
    if "delivery_fee" in updates and updates["delivery_fee"] is None:
        raise ValueError("delivery_fee cannot be null")

    new_status = updates.get("status", order.status)
    if new_status == OrderStatus.delivered:
        if "delivered_at" not in updates and order.delivered_at is None:
            updates["delivered_at"] = utc_now()
    elif "status" in updates and "delivered_at" not in updates:
        updates["delivered_at"] = None

    new_delivered_at = updates.get("delivered_at", order.delivered_at)
    if new_status == OrderStatus.delivered and new_delivered_at is None:
        raise ValueError("delivered_at is required when status is 'delivered'")
    if new_status != OrderStatus.delivered and new_delivered_at is not None:
        raise ValueError(
            "delivered_at can only be set when status is 'delivered'"
        )
    if (
        new_delivered_at is not None
        and new_delivered_at.tzinfo is not None
        and order.ordered_at.tzinfo is not None
        and new_delivered_at <= order.ordered_at
    ):
        raise ValueError("delivered_at must be after ordered_at")

    order.sqlmodel_update(updates)
    session.add(order)
    session.commit()
    assert order.order_id is not None
    updated = get_order(session, order.order_id)
    assert updated is not None
    return updated


def delete_order(session: Session, order: Order) -> None:
    assert order.order_id is not None
    order_data = order.model_dump(mode="json")
    order_data["items"] = [item.model_dump(mode="json") for item in order.items]
    archive_deleted_item(
        session,
        entity_type="order",
        entity_id=order.order_id,
        data=order_data,
    )
    session.commit()
