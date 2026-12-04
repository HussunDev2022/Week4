from typing import Annotated, Any

from fastapi import APIRouter, HTTPException, Query, Response, status

from .. import crud
from ..dependencies import OrderDep, SessionDep
from ..models import (
    OrderCreate,
    OrderDetail,
    OrderRead,
    OrderStatus,
    OrderUpdate,
)

router = APIRouter(prefix="/orders", tags=["orders"])


@router.get("", response_model=list[OrderRead])
def list_orders(
    session: SessionDep,
    customer_id: int | None = None,
    order_status: Annotated[OrderStatus | None, Query(alias="status")] = None,
    city: str | None = None,
    limit: Annotated[int, Query(ge=1, le=100)] = 20,
    offset: Annotated[int, Query(ge=0)] = 0,
) -> Any:
    return crud.list_orders(
        session,
        customer_id=customer_id,
        order_status=order_status,
        city=city,
        limit=limit,
        offset=offset,
    )


@router.get("/{order_id}", response_model=OrderDetail)
def get_order(order: OrderDep) -> Any:
    return order


@router.post(
    "", response_model=OrderDetail, status_code=status.HTTP_201_CREATED
)
def create_order(payload: OrderCreate, session: SessionDep) -> Any:
    try:
        return crud.create_order(session, payload)
    except LookupError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)
        ) from exc
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)
        ) from exc


@router.patch("/{order_id}", response_model=OrderDetail)
def update_order(
    order: OrderDep, payload: OrderUpdate, session: SessionDep
) -> Any:
    try:
        return crud.update_order(session, order, payload)
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)
        ) from exc


@router.delete("/{order_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_order(order: OrderDep, session: SessionDep) -> Response:
    crud.delete_order(session, order)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
