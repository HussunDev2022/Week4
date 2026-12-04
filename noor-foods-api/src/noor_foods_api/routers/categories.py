from typing import Any

from fastapi import APIRouter, HTTPException, status

from .. import crud
from ..dependencies import SessionDep
from ..models import CategoryCreate, CategoryRead

router = APIRouter(prefix="/categories", tags=["categories"])


@router.get("", response_model=list[CategoryRead])
def list_categories(session: SessionDep) -> Any:
    return crud.list_categories(session)


@router.get("/{category_id}", response_model=CategoryRead)
def get_category(category_id: int, session: SessionDep) -> Any:
    category = crud.get_category(session, category_id)
    if category is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Category not found"
        )
    return category


@router.post(
    "", response_model=CategoryRead, status_code=status.HTTP_201_CREATED
)
def create_category(payload: CategoryCreate, session: SessionDep) -> Any:
    return crud.create_category(session, payload)


