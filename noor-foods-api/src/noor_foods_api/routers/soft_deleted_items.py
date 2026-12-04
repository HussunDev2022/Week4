from typing import Annotated, Any

from fastapi import APIRouter, Query

from .. import crud
from ..dependencies import SessionDep
from ..models import SoftDeletedItemRead

router = APIRouter(prefix="/soft-deleted-items", tags=["soft-deleted-items"])


@router.get("", response_model=list[SoftDeletedItemRead])
def list_soft_deleted_items(
    session: SessionDep,
    entity_type: str | None = None,
    limit: Annotated[int, Query(ge=1, le=100)] = 20,
    offset: Annotated[int, Query(ge=0)] = 0,
) -> Any:
    return crud.list_soft_deleted_items(
        session,
        entity_type=entity_type,
        limit=limit,
        offset=offset,
    )
